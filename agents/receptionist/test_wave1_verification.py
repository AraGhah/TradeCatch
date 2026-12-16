"""Wave 1 verification: offline checks for the receptionist acceptance criteria.

Deterministic and local: no network beyond a loopback test server, no model, no
LiveKit room. What these tests cannot show (sound, latency on a real line, what the
voice model actually says) is in docs/receptionist/WAVE-1-VERIFICATION.md.
"""

from __future__ import annotations

import asyncio
import os
import unittest
from unittest import mock

from aiohttp import web
from aiohttp.test_utils import TestServer

from tool_results import format_availability
from tradecatch_api import TradeCatchClient
from transfer import TransferSettings
from urgency import EMERGENCY, NOT_URGENT, URGENT, classify

BODY = {"number": "+14382314700", "callId": "call-wave1", "language": "fr"}


def level(text: str) -> str | None:
    heard = classify(text)
    return heard.level if heard else None


# -- skill 05: urgency corpus ----------------------------------------------------


class UrgencyCorpusTests(unittest.TestCase):
    """French and English: direct danger, stated urgency, "it can wait", ordinary
    requests, and words that only look like danger."""

    def test_direct_danger_in_both_languages_is_an_emergency(self):
        for said in [
            "I smell gas in the kitchen",
            "There's smoke coming out of the electrical panel",
            "The outlet is sparking",
            "Water is pouring through the ceiling",
            "My basement is flooding",
            "There's a fire in the garage",
            "Ça sent le gaz dans le sous-sol",
            "Il y a de la fumée qui sort du panneau",
            "L'eau rentre partout dans le sous-sol",
            "Le sous-sol est inondé",
            "Il y a des étincelles dans la prise",
            "Mon détecteur de monoxyde sonne",
        ]:
            with self.subTest(said=said):
                self.assertEqual(level(said), EMERGENCY)

    def test_stated_urgency_without_danger_is_urgent_not_an_emergency(self):
        for said in [
            "It's kind of urgent",
            "I need a plumber today",
            "Can someone come as soon as possible",
            "C'est quand même urgent",
            "J'aurais besoin de quelqu'un aujourd'hui même",
            "Le plus vite possible s'il vous plaît",
        ]:
            with self.subTest(said=said):
                self.assertEqual(level(said), URGENT)

    def test_it_can_wait_including_the_quebec_idiom(self):
        for said in [
            "No rush, whenever you can",
            "It's not an emergency",
            "Y'a pas le feu",
            "Il n'y a pas le feu",
            "Ce n'est pas une urgence",
            "Ça peut attendre la semaine prochaine",
        ]:
            with self.subTest(said=said):
                self.assertEqual(level(said), NOT_URGENT)

    def test_ordinary_estimates_and_minor_problems_say_nothing_about_urgency(self):
        for said in [
            "I'd like a quote to replace my water heater",
            "Je voudrais une estimation pour une salle de bain",
            "It's leaking a little under the sink",
            "On a un petit dégât d'eau sous l'évier",
            "Ma fournaise fait du bruit",
            "The smoke detector is beeping, the battery is low",
            "Je veux installer un détecteur de fumée",
            "A gas stove installation quote",
            "Un foyer au bois à ramoner",
        ]:
            with self.subTest(said=said):
                self.assertIsNone(level(said))

    def test_equipment_named_after_a_danger_is_not_an_emergency(self):
        # Fixed in Wave 1: each of these used to be reported to the owner as an emergency.
        for said in [
            "I need a quote to install flood lights",
            "My flood light stopped working",
            "Can you replace the spark plugs on my generator",
            "I want a quote for a fire pit",
            "Can you install a fire extinguisher",
            "I need a fire inspection for my restaurant",
        ]:
            with self.subTest(said=said):
                self.assertIsNone(level(said))

    @unittest.expectedFailure
    def test_implied_flooding_without_the_usual_words(self):
        # OPEN (documented in WAVE-1-VERIFICATION.md): the rules need an explicit cue
        # ("flooding", "partout", "pouring"). The voice model may still record the
        # emergency itself; that is unverified until live calls.
        for said in [
            "The water keeps coming in under the door and it's getting deeper",
            "L'eau monte dans le sous-sol",
        ]:
            self.assertEqual(level(said), EMERGENCY, said)

    @unittest.expectedFailure
    def test_a_past_flood_is_not_an_emergency_now(self):
        # OPEN: "flood" in the past tense still reads as danger now.
        self.assertIsNone(level("We had a flood last year and want to waterproof the basement"))


# -- skill 01: a calendar failure is never "no availability" ------------------------


class AvailabilityFailureTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.requests = 0
        self.statuses: list[int] = []
        self.delay = 0.0

        async def handle(request: web.Request) -> web.Response:
            self.requests += 1
            await request.read()
            if self.delay:
                await asyncio.sleep(self.delay)
            status = self.statuses.pop(0) if self.statuses else 200
            if status != 200:
                return web.json_response({"error": "nope"}, status=status)
            return web.json_response(
                {"ok": True, "availability": {"ok": False, "reason": "unavailable"}}
            )

        app = web.Application()
        app.router.add_post("/api/receptionist/agent/availability", handle)
        self.server = TestServer(app)
        await self.server.start_server()
        self.client = TradeCatchClient(str(self.server.make_url("/")), "s3cret", retry_pause=0)

    async def asyncTearDown(self):
        await self.server.close()

    def assert_not_no_availability(self, text: str):
        lowered = text.lower()
        self.assertNotIn("no openings", lowered)
        self.assertNotIn("fully booked", lowered)
        self.assertIn("do not say anything is booked", lowered)

    async def test_rate_limited_and_unauthorized_are_failures_not_an_empty_calendar(self):
        for status in (429, 401):
            with self.subTest(status=status):
                self.requests = 0
                self.statuses = [status]
                result = await self.client.availability(BODY)
                self.assertIsNone(result)
                self.assertEqual(self.requests, 1, "a 4xx is not retried")
                text = format_availability(result, [])
                self.assertIn("could not be reached", text)
                self.assert_not_no_availability(text)

    async def test_a_timeout_is_a_failure_not_an_empty_calendar(self):
        self.delay = 2.5
        with mock.patch.dict(os.environ, {"AGENT_AVAILABILITY_TIMEOUT_SECONDS": "1"}):
            result = await self.client.availability(BODY)
        self.assertIsNone(result)
        self.assertEqual(self.requests, 2, "one retry within the budget, then stop")
        self.assert_not_no_availability(format_availability(result, []))

    async def test_the_servers_unavailable_reason_is_not_read_as_no_openings(self):
        result = await self.client.availability(BODY)
        self.assertEqual(result, {"ok": False, "reason": "unavailable"})
        text = format_availability(result, [])
        self.assertIn("unavailable right now", text)
        self.assert_not_no_availability(text)

    def test_only_the_no_openings_reason_says_there_are_no_openings(self):
        self.assertIn("no openings", format_availability({"ok": False, "reason": "no_openings"}, []))
        for result in (None, {"ok": False, "reason": "unavailable"}, {"ok": False}):
            with self.subTest(result=result):
                self.assertNotIn("no openings", format_availability(result, []))


# -- transfers stay off -----------------------------------------------------------

try:
    import agent as A
    import warm_transfer as W
    from test_agent_flow import FakeJob, FlowCase, ctx_for
except ImportError as err:  # livekit-agents is not installed here
    FlowCase = None
    _IMPORT_ERROR = err

OFF = TransferSettings(mode="off", problem="AGENT_TRANSFER_MODE=off")

if FlowCase is not None:

    class TransfersOffTests(FlowCase):
        """With AGENT_TRANSFER_MODE=off no transfer starts, whatever lines the business
        saved: the tenant's config cannot switch transfers back on."""

        transfers = OFF

        async def test_a_person_is_requested_but_nobody_is_dialed(self):
            self.assertTrue(self.cfg.get("transferE164"), "the business has a saved line")
            reply = await self.agent.transfer_to_human(ctx_for(self.session))
            self.assertIn("not available", reply)
            self.assertEqual(self.job.transfers, [])
            self.assertEqual(self.job.bridges, [])
            self.assertFalse(self.call.transfer and self.call.transfer.get("completed"))

        async def test_an_emergency_is_not_transferred_and_keeps_the_911_advice(self):
            self.assertTrue(self.cfg.get("emergencyTransferE164"))
            reply = await self.agent.transfer_emergency(ctx_for(self.session))
            self.assertEqual(self.job.transfers, [])
            self.assertEqual(self.job.bridges, [])
            self.assertIn("911", reply)
            self.assertTrue(self.call.emergency)

        async def test_a_department_named_by_the_caller_changes_nothing(self):
            reply = await self.agent.transfer_to_human(ctx_for(self.session), "Service")
            self.assertEqual(self.job.transfers, [])
            self.assertIn("not available", reply)

    class ReferOffTests(unittest.IsolatedAsyncioTestCase):
        """The personal-contacts hand-off calls refer_transfer directly; before Wave 1 it
        sent a REFER even with transfers off."""

        async def asyncSetUp(self):
            self.job = FakeJob()
            self._patch = W.get_job_context
            W.get_job_context = lambda: self.job

        async def asyncTearDown(self):
            W.get_job_context = self._patch

        async def test_no_refer_when_transfers_are_off(self):
            outcome = await W.refer_transfer(identity="sip_1", number="+14385550001", settings=OFF)
            self.assertFalse(outcome.connected)
            self.assertEqual(outcome.failure.kind, "unavailable")
            self.assertEqual(self.job.transfers, [])

        async def test_a_refer_still_runs_when_transfers_are_on(self):
            on = TransferSettings(mode="blind")
            outcome = await W.refer_transfer(identity="sip_1", number="+14385550001", settings=on)
            self.assertTrue(outcome.connected)
            self.assertEqual(self.job.transfers, ["tel:+14385550001"])


if __name__ == "__main__":
    unittest.main()
