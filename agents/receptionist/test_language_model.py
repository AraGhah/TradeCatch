"""The request sent to the pipeline's language model: no hidden thinking, no wall of nulls."""

import os
import unittest
from unittest import mock

from tuning import llm_priority, llm_reasoning

try:
    import agent as A
    from livekit.agents import inference, llm
    from livekit.agents.voice import events as A_events
    from livekit.agents.llm.utils import prepare_function_arguments
    from test_agent_flow import FlowCase, ctx_for
except ImportError as err:  # livekit-agents is not installed here
    raise unittest.SkipTest(f"livekit-agents unavailable: {err}")

KEYS = {"LIVEKIT_API_KEY": "key", "LIVEKIT_API_SECRET": "secret", "LIVEKIT_URL": "wss://x.test"}


class OptionTests(unittest.TestCase):
    def test_no_reasoning_where_the_model_allows_it(self):
        self.assertEqual(llm_reasoning({}, "openai/gpt-6-luna"), "none")
        self.assertIsNone(llm_reasoning({}, "openai/gpt-6.1-sol"), "its lowest effort is low")
        self.assertIsNone(llm_reasoning({}, "google/gemini-3-flash"))

    def test_the_operator_can_choose_or_send_nothing(self):
        env = {"AGENT_LLM_REASONING": "low"}
        self.assertEqual(llm_reasoning(env, "openai/gpt-6-luna"), "low")
        env = {"AGENT_LLM_REASONING": "default"}
        self.assertIsNone(llm_reasoning(env, "openai/gpt-6-luna"))

    def test_priority_is_off_unless_asked_for(self):
        self.assertFalse(llm_priority({}))
        self.assertTrue(llm_priority({"AGENT_LLM_PRIORITY": "on"}))

    def test_the_session_model_carries_them(self):
        with mock.patch.dict(os.environ, {**KEYS, "AGENT_LLM_PRIORITY": "on"}):
            os.environ.pop("AGENT_LLM_REASONING", None)
            model = A._language_model("openai/gpt-6-luna")
        self.assertIsInstance(model, inference.LLM)
        self.assertEqual(model._effort, "none")
        self.assertEqual(model._opts.inference_class, "priority")


class ReasoningTests(unittest.TestCase):
    """Fast on an ordinary turn; never at the price of an emergency."""

    def effort_for(self, *caller_lines, env=None):
        sent = {}
        with mock.patch.dict(os.environ, {**KEYS, **(env or {})}):
            model = A._language_model("openai/gpt-6-luna")
        ctx = llm.ChatContext()
        for line in caller_lines:
            ctx.add_message(role="user", content=line)
        with mock.patch.object(inference.LLM, "chat", lambda self, **kw: sent.update(kw)):
            model.chat(chat_ctx=ctx, tools=[])
        return sent["extra_kwargs"].get("reasoning_effort")

    def test_an_ordinary_turn_does_not_think(self):
        for line in ("Mon robinet coule depuis hier.", "I need a technician.", "C'est urgent."):
            with self.subTest(line):
                self.assertEqual(self.effort_for(line), "none")

    def test_an_emergency_does_for_the_rest_of_the_call(self):
        for line in ("Ça sent le gaz chez nous!", "Water is pouring in and I can't stop it!"):
            with self.subTest(line):
                self.assertEqual(self.effort_for(line), "low")
                self.assertEqual(self.effort_for(line, "Marc Tremblay."), "low")

    def test_the_operators_choice_is_kept(self):
        env = {"AGENT_LLM_REASONING": "medium"}
        self.assertEqual(self.effort_for("Ça sent le gaz!", env=env), "medium")
        self.assertIsNone(self.effort_for("Bonjour.", env={"AGENT_LLM_REASONING": "default"}))


class ReplyCase(FlowCase):
    """Runs the model's stream through the agent."""

    async def reply(self, *deltas, said="Je m'appelle Marc Tremblay.", role="user"):
        ctx = llm.ChatContext()
        ctx.add_message(role=role, content=said)

        async def model(agent, chat_ctx, tools, settings):
            for delta in deltas:
                yield llm.ChatChunk(id="1", delta=delta)

        with mock.patch.object(A.Agent.default, "llm_node", model):
            chunks = [c async for c in self.agent.llm_node(ctx, [], None)]
        return [c if isinstance(c, str) else (c.delta.content or c.delta.tool_calls[0].name) for c in chunks]

    @staticmethod
    def tool(name):
        return llm.ChoiceDelta(tool_calls=[llm.FunctionToolCall(name=name, arguments="{}", call_id="c")])


class ListeningWordTests(ReplyCase):
    """A reply that only saves is not silent."""

    async def test_a_silent_save_starts_with_a_word_and_varies_it(self):
        self.agent._lang.switch("fr")
        first = await self.reply(self.tool("record_details"))
        second = await self.reply(self.tool("record_details"))
        self.assertEqual(first, ["D'accord. ", "record_details"])
        self.assertEqual(second, ["Je vois. ", "record_details"])

    async def test_quiet_while_the_language_is_unknown(self):
        said = await self.reply(self.tool("record_details"), said="Marc Tremblay.")
        self.assertEqual(said, ["record_details"])

    async def test_in_english(self):
        self.agent._lang.switch("en")
        said = await self.reply(self.tool("record_details"), said="My name is Mark Johnson.")
        self.assertEqual(said[0], "Okay. ")

    async def test_nothing_is_added_to_a_reply_that_speaks(self):
        said = await self.reply(llm.ChoiceDelta(content="Enchantée, Marc."), self.tool("record_details"))
        self.assertEqual(said, ["Enchantée, Marc.", "record_details"])

    async def test_nor_before_other_tools_or_after_a_tool_result(self):
        for name in ("transfer_to_human", "transfer_emergency", "end_call", "book_appointment"):
            with self.subTest(name):
                self.assertEqual(await self.reply(self.tool(name)), [name])
        self.assertEqual(await self.reply(self.tool("record_details"), role="assistant"), ["record_details"])


class AskedOnceTests(ReplyCase):
    """The question goes before the save or after it, never both."""

    def done(self, *names, error=False):
        ev = A_events.FunctionToolsExecutedEvent(
            function_calls=[llm.FunctionCall(call_id=n, name=n, arguments="{}") for n in names],
            function_call_outputs=[
                llm.FunctionCallOutput(call_id=n, name=n, output="", is_error=error, reply_required=True)
                for n in names
            ],
        )
        self.agent._on_tools_done(ev)
        return ev.has_tool_reply

    async def test_no_second_reply_after_a_question(self):
        halves = [llm.ChoiceDelta(content=c) for c in ("Is it still ", "leaking?")]
        await self.reply(*halves, self.tool("record_details"))
        self.assertFalse(self.done("record_details"))

    async def test_the_reply_goes_on_after_a_mere_acknowledgment_or_an_error(self):
        await self.reply(llm.ChoiceDelta(content="Enchantée, Marc."), self.tool("record_details"))
        self.assertTrue(self.done("record_details"))
        await self.reply(self.tool("record_details"))
        self.assertTrue(self.done("record_details"))
        await self.reply(llm.ChoiceDelta(content="Quelle ville?"), self.tool("record_details"))
        self.assertTrue(self.done("record_details", error=True))

    async def test_a_lookup_or_a_transfer_always_answers(self):
        for name in ("check_availability", "book_appointment", "transfer_to_human"):
            with self.subTest(name):
                await self.reply(llm.ChoiceDelta(content="Jeudi, c'est bien ça?"), self.tool(name))
                self.assertTrue(self.done("record_details", name))


class WaitForTheYesTests(ReplyCase):
    """"C'est bien ça?" is a question: nothing is booked until it is answered."""

    async def test_booking_waits_for_the_answer_and_says_nothing_more(self):
        await self.reply(llm.ChoiceDelta(content="Mardi à neuf heures, c'est bien ça?"), self.tool("book_appointment"))
        out = await self.agent.book_appointment(ctx_for(self.session), 1)
        self.assertIn("NOT done yet", out)
        self.assertEqual(self.client.book_calls, [])
        ev = A_events.FunctionToolsExecutedEvent(
            function_calls=[llm.FunctionCall(call_id="c", name="book_appointment", arguments="{}")],
            function_call_outputs=[
                llm.FunctionCallOutput(call_id="c", name="book_appointment", output=out, is_error=False, reply_required=True)
            ],
        )
        self.agent._on_tools_done(ev)
        self.assertFalse(ev.has_tool_reply)

    async def test_a_question_said_just_before_counts_too(self):
        self.call.add_turn("caller", "Mardi matin.")
        self.call.add_turn("agent", "Mardi à neuf heures, c'est bien ça?")
        for tool in (self.agent.book_appointment, self.agent.move_appointment):
            with self.subTest(tool.__name__ if hasattr(tool, "__name__") else str(tool)):
                args = (1,) if tool == self.agent.book_appointment else (1, 1)
                self.assertIn("NOT done yet", await tool(ctx_for(self.session), *args))

    async def test_no_goodbye_between_the_yes_and_the_booking(self):
        self.agent._end_checked = True  # an earlier check does not use this one up
        await self.agent.check_availability(ctx_for(self.session))
        self.call.add_turn("agent", "Mardi à neuf heures, c'est bien ça?")
        self.call.add_turn("caller", "Oui, au revoir!")
        self.assertIn("NOT booked", await self.agent.end_call(ctx_for(self.session)))
        self.assertFalse(self.agent._closing)
        # A caller who does not want a time after all is let go.
        ctx = ctx_for(self.session)
        ctx.wait_for_playout = mock.AsyncMock()
        self.assertEqual(await self.agent.end_call(ctx), "Call ended.")

    async def test_the_yes_lets_it_through(self):
        self.call.add_turn("agent", "Mardi à neuf heures, c'est bien ça?")
        self.call.add_turn("caller", "Oui.")
        self.assertIsNone(self.agent._unanswered("book_appointment", 1))

    async def test_held_once_only_for_each_choice(self):
        self.call.add_turn("agent", "C'est bien ça?")
        self.assertIsNotNone(self.agent._unanswered("book_appointment", 1))
        self.assertIsNone(self.agent._unanswered("book_appointment", 1))
        self.assertIsNotNone(self.agent._unanswered("book_appointment", 2))


class BriefToolTests(FlowCase):
    async def asyncSetUp(self):
        await super().asyncSetUp()
        self.tools = {t.info.name: t for t in self.agent.tools}

    def on_the_wire(self, tools):
        ctx = llm.ToolContext([A._brief_tool(t) for t in tools])
        return {d["function"]["name"]: d["function"] for d in ctx.parse_function_tools("openai")}

    async def test_only_the_long_form_loses_the_strict_schema(self):
        sent = self.on_the_wire(self.tools.values())
        self.assertEqual(set(sent), set(self.tools))
        self.assertEqual([n for n, f in sent.items() if not f.get("strict")], ["record_details"])
        self.assertTrue(sent["book_appointment"]["strict"])

    async def test_the_model_reads_the_same_tool(self):
        sent = self.on_the_wire([self.tools["record_details"]])["record_details"]
        self.assertEqual(sent["description"], self.tools["record_details"].info.description)
        self.assertEqual(len(sent["parameters"]["properties"]), 19)
        self.assertEqual(sent["parameters"].get("required", []), [])
        self.assertIn("civic number", sent["parameters"]["properties"]["street_number"]["description"])

    async def test_fields_left_out_take_their_defaults(self):
        tool = self.tools["record_details"]
        args, kwargs = prepare_function_arguments(
            fnc=tool, json_arguments='{"city":"Montréal"}', call_ctx=mock.Mock(spec=A.RunContext)
        )
        self.assertIn("Montréal", [*args, *kwargs.values()])
        self.assertNotIn(True, [*args, *kwargs.values()])


if __name__ == "__main__":
    unittest.main()
