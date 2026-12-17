"""The real receptionist for `lk agent debugger`, with a fake TradeCatch server.

The production entrypoint waits for a phone (SIP) caller and talks to the real server;
this one answers the console at once, with the instructions TradeCatch serves
(config.json, from dump_config.ts) and live_eval/fakes.py instead of the server, so no
booking or report reaches production.

Run from agents/receptionist:
  lk agent debugger start live_eval/debug_agent.py            (text turns)
  lk agent debugger start --audio live_eval/debug_agent.py    (spoken turns: the real audio path)

Environment:
  LIVE_EVAL_VOICE=cascade   speech-to-text -> LLM -> a standard voice (the pipeline an
                            ElevenLabs voice uses; the Québec key terms apply here).
                            Default: the voice production answers with (realtime, unless
                            ELEVENLABS_API_KEY and a cloned or standard voice are set).
  EVAL_BOOK_FAILS=1         every booking fails as a timeout would.
  EVAL_SLOW_SECONDS=8       every server call takes this long.
  EVAL_AVAILABILITY_FAILS=1 the availability lookup gets no answer.
"""

from __future__ import annotations

import json
import logging
import os
import sys
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE))

from livekit.agents import AgentServer, AgentSession, JobContext, cli, inference  # noqa: E402

try:  # plugins register on the main thread; console mode runs prewarm on another one
    from livekit.plugins import silero  # noqa: E402,F401
except Exception:
    pass

import agent as A  # noqa: E402
from call_record import CallRecord  # noqa: E402
from fakes import FakeTradeCatch  # noqa: E402
from voice import cascade_settings  # noqa: E402

logger = logging.getLogger("receptionist.eval")

server = AgentServer()
server.setup_fnc = A.prewarm


def _cascade(vad: Any, options: dict[str, Any]) -> AgentSession:
    from livekit.agents import tts as lk_tts

    settings = cascade_settings(os.environ)
    session_options = dict(options)
    session_options["turn_handling"] = A.cascade_turn_handling(options.get("turn_handling"))
    return AgentSession(
        stt=A._speech_to_text(settings, None),
        llm=inference.LLM(settings.llm),
        tts=lk_tts.FallbackAdapter([inference.TTS(settings.fallback_tts)]),
        vad=vad,
        **session_options,
    )


def _transcript_listener(agent: Any) -> Any:
    """Console mode has no phone participant for the language listener to hear. This
    stands in for it, from the voice session's own final transcripts: the request check
    and the language decision run on the same code paths as on a call; only the
    recogniser's language tag is replaced by the language of the words.
    LIVE_EVAL_LISTENER=off leaves the model to follow the caller alone."""
    import phrases
    from language import Heard

    def on_transcribed(ev: Any) -> None:
        text = (getattr(ev, "transcript", "") or "").strip()
        if not text or not getattr(ev, "is_final", False):
            return
        wanted = phrases.language_request(text)
        if wanted:
            agent._on_listener_request(wanted)
        words = phrases.speech_language(text)
        tag = str(getattr(ev, "language", "") or "") or words
        agent._on_heard(Heard(tag, phrases.count_words(text), None, text_language=words))

    return on_transcribed


@server.rtc_session(agent_name="tradecatch-receptionist-eval")
async def entrypoint(ctx: JobContext) -> None:
    cfg = json.loads((HERE / "config.json").read_text(encoding="utf-8"))
    client = FakeTradeCatch(
        book_fails=os.environ.get("EVAL_BOOK_FAILS") == "1",
        slow_seconds=float(os.environ.get("EVAL_SLOW_SECONDS") or 0),
        availability_fails=os.environ.get("EVAL_AVAILABILITY_FAILS") == "1",
    )
    call = CallRecord(call_id="eval-debug", number="+14385597100", from_e164="+15145550142")
    agent = A.ReceptionistAgent(cfg=cfg, call=call, client=client, sip_identity=None)
    options: dict[str, Any] = {"user_away_timeout": agent.check_in_seconds}
    turn_handling = A.turn_handling_from_env(os.environ)
    if turn_handling:
        options["turn_handling"] = turn_handling
    vad = ctx.proc.userdata.get("vad")
    if os.environ.get("LIVE_EVAL_VOICE") == "cascade" and vad is not None:
        session = _cascade(vad, options)
        logger.info("eval voice: cascade")
    else:
        session = A.build_session(cfg, vad, options)
    agent.attach(session, ctx)
    if os.environ.get("LIVE_EVAL_LISTENER", "transcript") == "transcript":
        session.on("user_input_transcribed", _transcript_listener(agent))

    async def report() -> None:
        logger.info(
            "EVAL RESULT booked=%s address=%r confirmed=%s book_calls=%s",
            call.booked,
            call.address.formatted() if not call.address.empty else None,
            call.address_confirmed,
            json.dumps(client.book_calls, ensure_ascii=False),
        )

    ctx.add_shutdown_callback(report)
    await session.start(agent=agent, room=ctx.room)


if __name__ == "__main__":
    cli.run_app(server)
