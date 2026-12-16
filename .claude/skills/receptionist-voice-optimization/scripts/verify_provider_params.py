"""Check that the SDK installed here still has what the agent relies on.

    python verify_provider_params.py

Needs agents/receptionist/requirements.txt installed. Offline: no call, no credits.
"""

from __future__ import annotations

import inspect
import re
import sys
from pathlib import Path

AGENT_DIR = Path(__file__).resolve().parents[4] / "agents" / "receptionist"


def main() -> int:
    try:
        from livekit.agents import Agent, AgentSession, RunContext, inference
        from livekit.agents.inference.realtime import gpt_live as inference_live
        from livekit.agents.llm._realtime import gpt_live
    except ImportError as error:
        print(f"Cannot import the SDK: {error}")
        return 2
    import livekit.agents

    sys.path.insert(0, str(AGENT_DIR))
    from tuning import delegation_options

    results: list[tuple[str, bool]] = []

    def check(label: str, ok: bool) -> None:
        results.append((label, bool(ok)))

    check("inference.DuplexModel takes voice and extra_kwargs",
          {"voice", "extra_kwargs"} <= set(inspect.signature(inference.DuplexModel).parameters))
    supported = set(inference_live.OpenAIResponsesOptions.__annotations__)
    sent = delegation_options({})["responses_options"]
    check(f"backend options sent are supported: {sorted(sent)}", set(sent) <= supported)
    source = inspect.getsource(gpt_live)
    for name in ("append_commentary", "append_instructions"):
        check(f"gpt-live session has {name}", f"def {name}(" in source)
    check("gpt-live raw server events are emitted", "openai_server_event_received" in source)
    check("Agent.duplex_session exists", hasattr(Agent, "duplex_session"))
    check("AgentSession.reset_away_timer exists", hasattr(AgentSession, "reset_away_timer"))
    check("RunContext.with_filler exists", hasattr(RunContext, "with_filler"))

    own = set(re.findall(r"^\s+self\.(_?[a-z_]+)(?::[^=\n]+)? = ", (AGENT_DIR / "agent.py").read_text(encoding="utf-8"), re.M))
    sdk = set(vars(Agent(instructions="x")))
    clash = sorted(own & sdk)
    check(f"no attribute of ours overwrites an SDK Agent attribute {clash or ''}", not clash)

    print(f"livekit-agents {livekit.agents.__version__}")
    for label, ok in results:
        print(f"{'ok  ' if ok else 'FAIL'} {label}")
    return 0 if all(ok for _, ok in results) else 1


if __name__ == "__main__":
    sys.exit(main())
