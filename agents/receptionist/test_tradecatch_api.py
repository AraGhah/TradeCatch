import asyncio
import unittest
from unittest.mock import patch

from aiohttp import web
from aiohttp.test_utils import TestServer

from tradecatch_api import (
    REPORT_NOT_FOUND_RETRIES,
    REPORT_PAUSES_SECONDS,
    TradeCatchClient,
    _seconds,
)

BODY = {"number": "+14382314700", "callId": "call-abc123", "language": "fr"}


class ClientTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.requests: list[dict] = []
        # Status codes to answer with, in order; 200 once the list is used up.
        self.statuses: list[int] = []
        self.payload: dict = {"ok": True}

        async def handle(request: web.Request) -> web.Response:
            self.requests.append(
                {
                    "path": request.path,
                    "auth": request.headers.get("Authorization"),
                    "actor": request.headers.get("X-Ops-Actor"),
                    "query": dict(request.query),
                    "body": await request.json() if request.method == "POST" else None,
                }
            )
            status = self.statuses.pop(0) if self.statuses else 200
            if status != 200:
                return web.json_response({"error": "nope"}, status=status)
            return web.json_response(self.payload)

        app = web.Application()
        for path in ("availability", "book", "report", "draft"):
            app.router.add_post(f"/api/receptionist/agent/{path}", handle)
        app.router.add_get("/api/receptionist/agent-config", handle)
        self.server = TestServer(app)
        await self.server.start_server()
        self.client = TradeCatchClient(
            str(self.server.make_url("/")), "s3cret", retry_pause=0
        )

    async def asyncTearDown(self):
        await self.server.close()

    async def test_requests_carry_the_ops_credentials(self):
        self.payload = {"ok": True, "recorded": True}
        self.assertTrue(await self.client.report(BODY))
        sent = self.requests[0]
        self.assertEqual(sent["auth"], "Bearer s3cret")
        self.assertEqual(sent["actor"], "livekit-agent")
        self.assertEqual(sent["body"], BODY)

    async def test_config_lookup_sends_the_caller_for_the_contacts_policy(self):
        self.payload = {"ok": True, "config": {"configId": "rc_1"}}
        self.assertEqual(
            await self.client.fetch_business_config("+14382314700", "+15145551111"),
            {"configId": "rc_1"},
        )
        self.assertEqual(
            self.requests[0]["query"], {"number": "+14382314700", "from": "+15145551111"}
        )
        await self.client.fetch_business_config("+14382314700")
        self.assertEqual(self.requests[1]["query"], {"number": "+14382314700"})

    async def test_report_retries_a_server_error_then_succeeds(self):
        self.statuses = [500, 502]
        self.payload = {"ok": True, "recorded": True}
        self.assertTrue(await self.client.report(BODY))
        self.assertEqual(len(self.requests), 3)

    async def test_report_waits_out_a_long_outage(self):
        # A deploy or a database pause: three attempts in three seconds lost the call.
        self.statuses = [503, 500, 429, 503, 408]
        self.payload = {"ok": True, "recorded": True}
        self.assertTrue(await self.client.report(BODY))
        self.assertEqual(len(self.requests), 6)
        self.assertGreaterEqual(sum(REPORT_PAUSES_SECONDS), 60)

    async def test_report_gives_up_in_the_end(self):
        self.statuses = [500] * 20
        self.assertFalse(await self.client.report(BODY))
        self.assertEqual(len(self.requests), len(REPORT_PAUSES_SECONDS) + 1)

    async def test_report_asks_a_loading_server_again_but_not_forever(self):
        self.statuses = [404]
        self.payload = {"ok": True, "recorded": True}
        self.assertTrue(await self.client.report(BODY))
        self.statuses = [404] * 20
        self.requests.clear()
        self.assertFalse(await self.client.report(BODY))
        self.assertEqual(len(self.requests), 1 + REPORT_NOT_FOUND_RETRIES)

    async def test_report_stays_within_its_budget(self):
        with patch("tradecatch_api.REPORT_BUDGET_SECONDS", 0.5):
            self.assertFalse(await self.client.report(BODY))
        self.assertEqual(self.requests, [])

    async def test_a_draft_is_sent_once_and_tells_if_it_was_kept(self):
        self.payload = {"ok": True, "saved": True}
        self.assertTrue(await self.client.draft(BODY))
        self.statuses = [500]
        self.assertFalse(await self.client.draft(BODY))
        self.assertEqual([r["path"] for r in self.requests], ["/api/receptionist/agent/draft"] * 2)
        self.assertTrue(self.client.drafts_supported)

    async def test_a_server_without_drafts_is_not_asked_all_call_long(self):
        self.statuses = [404, 404]
        await self.client.draft(BODY)
        self.assertTrue(self.client.drafts_supported)
        await self.client.draft(BODY)
        self.assertFalse(self.client.drafts_supported)

    async def test_a_rejected_request_is_not_retried(self):
        self.statuses = [401]
        self.assertFalse(await self.client.report(BODY))
        self.assertEqual(len(self.requests), 1)

    async def test_an_unrecorded_report_is_not_success(self):
        self.payload = {"ok": True, "recorded": False}
        self.assertFalse(await self.client.report(BODY))

    async def test_availability_returns_the_result_object(self):
        self.payload = {"ok": True, "availability": {"ok": True, "offers": []}}
        self.assertEqual(await self.client.availability(BODY), {"ok": True, "offers": []})

    async def test_availability_survives_one_server_error(self):
        # A cold server or a Worker restart used to make Sophie say "the calendar is not
        # responding" on the first 5xx. A lookup reads only, so one retry is safe.
        self.statuses = [503]
        self.payload = {"ok": True, "availability": {"ok": True, "offers": []}}
        self.assertEqual(await self.client.availability(BODY), {"ok": True, "offers": []})
        self.assertEqual(len(self.requests), 2)

    async def test_availability_gives_up_after_two_server_errors(self):
        self.statuses = [500, 502, 200]
        self.payload = {"ok": True, "availability": {"ok": True, "offers": []}}
        self.assertIsNone(await self.client.availability(BODY))
        self.assertEqual(len(self.requests), 2)

    async def test_availability_does_not_retry_a_rejection(self):
        self.statuses = [401]
        self.assertIsNone(await self.client.availability(BODY))
        self.assertEqual(len(self.requests), 1)

    async def test_book_retries_once_because_the_server_is_idempotent(self):
        self.statuses = [503]
        self.payload = {"ok": True, "booking": {"status": "confirmed", "label": "x"}}
        result = await self.client.book(BODY)
        self.assertEqual(result["status"], "confirmed")
        self.assertEqual(len(self.requests), 2)

    async def test_book_without_a_booking_object_is_a_failure(self):
        self.payload = {"ok": True}
        self.assertIsNone(await self.client.book(BODY))

    async def test_config_is_fetched_by_dialed_number(self):
        self.payload = {"config": {"instructions": "hi"}}
        self.assertEqual(
            await self.client.fetch_business_config("+14382314700"),
            {"instructions": "hi"},
        )
        self.assertEqual(self.requests[0]["query"], {"number": "+14382314700"})

    async def test_a_switched_off_line_returns_the_off_marker_not_a_config(self):
        self.payload = {
            "ok": True,
            "answering": False,
            "reason": "deactivated",
            "callerPolicy": {"kind": "receptionist_off", "messages": [{"lang": "en", "text": "Call back later."}]},
        }
        config = await self.client.fetch_business_config("+14382314700")
        self.assertIs(config["answering"], False)
        self.assertEqual(config["callerPolicy"]["kind"], "receptionist_off")
        self.assertNotIn("instructions", config)

    async def test_config_for_an_unknown_number_is_none(self):
        self.statuses = [404, 404]
        self.assertIsNone(await self.client.fetch_business_config("+19995550000"))
        # Read once more (a cold server's empty cache), the same number only; then final.
        self.assertEqual(len(self.requests), 2)
        self.assertEqual({r["query"]["number"] for r in self.requests}, {"+19995550000"})
        self.assertFalse(self.client.config_retryable)

    async def test_a_cold_server_404_is_read_again(self):
        # 2026-12-18 15:11: a real line got 404 from a server whose profiles were still
        # loading, and the call was answered with the default settings ("Lucie").
        self.statuses = [404]
        self.payload = {"config": {"instructions": "hi", "receptionistName": "Sophie"}}
        config = await self.client.fetch_business_config("+14382314700")
        self.assertEqual(config["receptionistName"], "Sophie")
        self.assertEqual(len(self.requests), 2)

    async def test_other_refusals_are_not_read_again(self):
        self.statuses = [401]
        self.assertIsNone(await self.client.fetch_business_config("+14382314700"))
        self.assertEqual(len(self.requests), 1)

    async def test_slow_config_can_finish_while_the_retry_is_pending(self):
        reads = []
        retried = asyncio.Event()
        cancelled = asyncio.Event()

        async def delayed(method, path, *, timeout, params):
            reads.append(params)
            if len(reads) == 1:
                await retried.wait()
                return 200, {"config": {"instructions": "ready"}}
            retried.set()
            try:
                await asyncio.Event().wait()
            finally:
                cancelled.set()

        with patch("tradecatch_api._seconds", return_value=0.15), patch.object(
            self.client, "_request", delayed
        ):
            cfg = await self.client.fetch_business_config("+15145550100", "+15145550101")
        self.assertEqual(cfg, {"instructions": "ready"})
        self.assertEqual(reads, [{"number": "+15145550100", "from": "+15145550101"}] * 2)
        self.assertTrue(cancelled.is_set())
        self.assertFalse(self.client.config_retryable)

    async def test_config_survives_one_server_error(self):
        # Without a config the call has no transfers and no booking at all.
        self.statuses = [503]
        self.payload = {"config": {"instructions": "hi", "transferE164": "+14389957350"}}
        config = await self.client.fetch_business_config("+14382314700")
        self.assertEqual(config["transferE164"], "+14389957350")
        self.assertEqual(len(self.requests), 2)

    async def test_concurrent_empty_cache_does_not_cancel_first_profile_load(self):
        reads = 0

        async def cold_start(*args, **kwargs):
            nonlocal reads
            reads += 1
            if reads == 1:
                await asyncio.sleep(0.22)
                return 200, {"config": {"instructions": "ready"}}
            return 404, {}

        with patch("tradecatch_api._seconds", return_value=0.15), patch.object(
            self.client, "_request", cold_start
        ):
            cfg = await self.client.fetch_business_config("+15145550100")
        self.assertEqual(reads, 2)
        self.assertEqual(cfg, {"instructions": "ready"})

    async def test_config_gives_up_after_two_server_errors(self):
        self.statuses = [500, 502, 200]
        self.payload = {"config": {"instructions": "hi"}}
        self.assertIsNone(await self.client.fetch_business_config("+14382314700"))
        self.assertEqual(len(self.requests), 2)
        self.assertTrue(self.client.config_retryable)

    async def test_an_unreachable_server_returns_none_instead_of_raising(self):
        client = TradeCatchClient("http://127.0.0.1:1", "s3cret", retry_pause=0)
        self.assertIsNone(await client.fetch_business_config("+14382314700"))
        self.assertIsNone(await client.availability(BODY))
        self.assertIsNone(await client.book(BODY))
        self.assertFalse(await client.report(BODY))


class EnvTests(unittest.TestCase):
    def test_seconds_clamps_nonsense_to_the_default(self):
        import os

        os.environ["TEST_SECONDS"] = "abc"
        self.assertEqual(_seconds("TEST_SECONDS", 4.0), 4.0)
        os.environ["TEST_SECONDS"] = "0.1"
        self.assertEqual(_seconds("TEST_SECONDS", 4.0), 4.0)
        os.environ["TEST_SECONDS"] = "12"
        self.assertEqual(_seconds("TEST_SECONDS", 4.0), 12.0)
        del os.environ["TEST_SECONDS"]

    def test_from_env_needs_both_values(self):
        import os

        saved = {k: os.environ.pop(k, None) for k in ("TRADECATCH_BASE_URL", "TRADECATCH_OPS_SECRET")}
        try:
            self.assertIsNone(TradeCatchClient.from_env())
            os.environ["TRADECATCH_BASE_URL"] = "https://example.test/"
            self.assertIsNone(TradeCatchClient.from_env())
            os.environ["TRADECATCH_OPS_SECRET"] = "x"
            self.assertIsNotNone(TradeCatchClient.from_env())
        finally:
            for key, value in saved.items():
                if value is None:
                    os.environ.pop(key, None)
                else:
                    os.environ[key] = value


if __name__ == "__main__":
    unittest.main()
