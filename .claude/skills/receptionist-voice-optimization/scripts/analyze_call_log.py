"""Summarise the agent log of one or more calls: check-ins, long gaps, lookups, bookings.

    lk agent logs > call.log        (start it before calling; stop it after the call)
    python analyze_call_log.py call.log

The log holds no caller words. Standard library only.
"""

from __future__ import annotations

import json
import re
import sys

PATTERNS = {
    "check-ins": r"caller quiet for .*checking in",
    "progress updates": r"a lookup is taking long",
    "unanswered turns prompted": r"prompting a reply",
    "web app calls that failed": r"/api/receptionist/.* (failed|returned)",
    "config unavailable": r"agent-config unavailable|using safe fallback",
    "availability": r"^availability",
    "booking held": r"^booking held",
    "booking result": r"^booking result",
    "false booking claims": r"booking claimed but none was made",
    "language decisions": r"^language decision|reply language drift",
    "voice used": r"^voice for this call|^backup voice",
}
GAP = re.compile(r"^reply gap ([\d.]+)s")
LONG_GAP_SECONDS = 4.0


def entries(path: str):
    raw = open(path, "rb").read()
    text = raw.decode("utf-16") if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else raw.decode("utf-8", "replace")
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            data = json.loads(line)
        except ValueError:
            yield "", line
            continue
        if isinstance(data, dict):
            yield str(data.get("timestamp", ""))[11:19], str(data.get("message", ""))


def main(paths: list[str]) -> int:
    if not paths:
        print(__doc__)
        return 2
    for path in paths:
        found: dict[str, list[str]] = {name: [] for name in PATTERNS}
        gaps: list[tuple[float, str]] = []
        for when, message in entries(path):
            for name, pattern in PATTERNS.items():
                if re.search(pattern, message):
                    found[name].append(f"{when} {message[:160]}")
            gap = GAP.match(message)
            if gap:
                gaps.append((float(gap.group(1)), when))
        print(f"== {path}")
        for name, lines in found.items():
            print(f"{name}: {len(lines)}")
            for line in lines[:20]:
                print(f"    {line}")
        long = [g for g in gaps if g[0] >= LONG_GAP_SECONDS]
        print(f"reply gaps: {len(gaps)} turns, {len(long)} of {LONG_GAP_SECONDS:.0f}s or more")
        for seconds, when in long:
            print(f"    {when} {seconds:.2f}s")
        results = " ".join(found["booking result"])
        if "booking result: confirmed" in results:
            print("BOOKING: confirmed at least once")
        elif found["booking result"] or found["booking held"]:
            print("BOOKING: attempted, never confirmed (see references/booking-reliability.md)")
        elif found["availability"]:
            print("BOOKING: times were looked up, booking never attempted")
        else:
            print(
                "BOOKING: no booking line. Either nobody asked, or the deployed agent is older "
                "than these log lines."
            )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
