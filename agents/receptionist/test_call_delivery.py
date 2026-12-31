"""The call reaches TradeCatch: one report whoever asks for it, and drafts on the way."""

import asyncio
import unittest

try:
    import agent as A
    from test_agent_flow import FlowCase, said
    from tradecatch_api import REPORT_BUDGET_SECONDS
except ImportError as err:  # livekit-agents is not installed here
    raise unittest.SkipTest(f"livekit-agents unavailable: {err}")


class ReportTests(FlowCase):
    async def test_the_shutdown_waits_for_the_report_being_sent(self):
        gate, order = asyncio.Event(), []

        async def slow(body):
            order.append("started")
            await gate.wait()
            order.append("accepted")
            return True

        self.client.report = slow
        closing = asyncio.create_task(self.agent.finish())
        await asyncio.sleep(0)
        shutdown = asyncio.create_task(self.agent.finish())
        await asyncio.sleep(0.02)
        self.assertFalse(shutdown.done(), "the process would exit in the middle of the report")
        gate.set()
        await asyncio.gather(closing, shutdown)
        self.assertEqual(order, ["started", "accepted"])
        self.assertTrue(self.agent._report_sent.is_set())

    async def test_cancelling_one_waiter_does_not_stop_the_report(self):
        gate, sent = asyncio.Event(), []

        async def slow(body):
            await gate.wait()
            sent.append(body)
            return True

        self.client.report = slow
        closing = asyncio.create_task(self.agent.finish())
        await asyncio.sleep(0.01)
        closing.cancel()
        await asyncio.sleep(0)
        gate.set()
        await self.agent.finish()
        self.assertEqual(len(sent), 1)

    async def test_a_handed_off_agent_reports_nothing(self):
        self.agent._handed_off = True
        await self.agent.finish()
        self.assertEqual(self.client.reports, [])

    def test_the_process_outlives_the_longest_report(self):
        self.assertGreater(A.SHUTDOWN_SECONDS, REPORT_BUDGET_SECONDS + A.REPORT_WAIT_SECONDS)
        self.assertEqual(A.server._shutdown_process_timeout, A.SHUTDOWN_SECONDS)


class DraftTests(FlowCase):
    async def asyncSetUp(self):
        await super().asyncSetUp()
        self.drafts = []
        self.client.drafts_supported = True

        async def draft(body):
            self.drafts.append(body)
            return True

        self.client.draft = draft
        self.agent.draft_first = 0.02
        self.agent.draft_every = 0.2

    async def test_what_the_caller_said_is_kept_during_the_call(self):
        said(self.agent, "user", "Mon robinet coule depuis hier")
        await asyncio.sleep(0.08)
        self.assertEqual(len(self.drafts), 1)
        self.assertEqual(self.drafts[0]["callId"], "call-abc123")
        self.assertIn("robinet", self.drafts[0]["transcript"][0]["text"])

    async def test_a_greeting_alone_is_not_a_call_to_keep(self):
        said(self.agent, "assistant", "Bonjour!")
        await asyncio.sleep(0.08)
        self.assertEqual(self.drafts, [])

    async def test_many_turns_go_out_together(self):
        for n in range(6):
            said(self.agent, "user", f"phrase {n}")
        await asyncio.sleep(0.08)
        for n in range(6):
            said(self.agent, "user", f"suite {n}")
        await asyncio.sleep(0.25)
        self.assertEqual(len(self.drafts), 2)
        self.assertEqual(len(self.drafts[1]["transcript"]), 12)

    async def test_nothing_is_sent_after_the_report(self):
        said(self.agent, "user", "Mon robinet coule")
        await self.agent.finish()
        said(self.agent, "user", "Allo?")
        await asyncio.sleep(0.1)
        self.assertEqual((len(self.client.reports), self.drafts), (1, []))

    async def test_a_server_without_drafts_is_left_alone(self):
        self.client.drafts_supported = False
        said(self.agent, "user", "Mon robinet coule")
        await asyncio.sleep(0.08)
        self.assertEqual(self.drafts, [])


if __name__ == "__main__":
    unittest.main()
