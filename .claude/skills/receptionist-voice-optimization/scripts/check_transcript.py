"""Count the faults a transcript can show: repeated check-ins, stock phrases, repeated
sentences, a booking announced twice or too early.

    python check_transcript.py transcript.txt

One turn per line, "agent: ..." or "caller: ..." (also "receptionist:", "client:"), or a
JSON list of {"speaker": ..., "text": ...}. Exit code 1 when a fault is found. It cannot
judge sound: that needs listening. Standard library only.
"""

from __future__ import annotations

import json
import re
import sys
import unicodedata

CHECK_INS = r"toujours la\b|m entendez|vous entendez|still there|can you hear|are you there"
STOCK = (
    r"je comprends parfaitement|merci pour cette information|je serais ravie? de vous aider|"
    r"excellente question|i completely understand|thank you for that information|"
    r"absolutely delighted|great question"
)
CLAIM = r"c est reserve|rendez vous est confirme|je vous ai reserve|you re (all )?booked|appointment is (booked|confirmed)"
AGENT = {"agent", "receptionist", "assistant", "receptionniste"}


def fold(text: str) -> str:
    plain = unicodedata.normalize("NFKD", text.replace("’", " ")).encode("ascii", "ignore").decode()
    return " ".join(re.findall(r"[a-z0-9]+", plain.lower()))


def turns(path: str) -> list[tuple[str, str]]:
    text = open(path, encoding="utf-8-sig").read()
    if text.lstrip().startswith("["):
        return [(str(t.get("speaker", "")).lower(), str(t.get("text", ""))) for t in json.loads(text)]
    out = []
    for line in text.splitlines():
        who, sep, said = line.partition(":")
        if sep and said.strip():
            out.append((who.strip().lower(), said.strip()))
    return out


def main(paths: list[str]) -> int:
    if len(paths) != 1:
        print(__doc__)
        return 2
    said = [t for who, t in turns(paths[0]) if who in AGENT]
    if not said:
        print("No receptionist lines found.")
        return 2
    folded = [fold(t) for t in said]
    check_ins = [t for t, f in zip(said, folded) if re.search(CHECK_INS, f)]
    stock = [t for t, f in zip(said, folded) if re.search(STOCK, f)]
    claims = [t for t, f in zip(said, folded) if re.search(CLAIM, f) and not t.rstrip().endswith("?")]
    seen: dict[str, int] = {}
    for turn in said:
        for sentence in re.split(r"(?<=[.!?])\s+", turn):
            key = fold(sentence)
            if len(key.split()) >= 5:
                seen[key] = seen.get(key, 0) + 1
    repeated = {k: n for k, n in seen.items() if n > 1}
    # The same civic number read in several turns is usually the address said again.
    numbers: dict[str, int] = {}
    for f in folded:
        for number in set(re.findall(r"\b\d{3,5}\b", f)):
            numbers[number] = numbers.get(number, 0) + 1
    again = {k: n for k, n in numbers.items() if n > 1}

    faults = 0
    for label, items, allowed in (
        ("silence check-ins", check_ins, 1),
        ("stock phrases", stock, 0),
        ("booking announced", claims, 1),
    ):
        print(f"{label}: {len(items)} (allowed {allowed})")
        for item in items:
            print(f"    {item}")
        faults += max(0, len(items) - allowed)
    print(f"repeated sentences: {len(repeated)}")
    for key, count in repeated.items():
        print(f"    x{count} {key}")
    print(f"numbers said in more than one turn (check for a repeated address): {again or 'none'}")
    faults += len(repeated)
    print("PASS" if not faults else f"FAIL: {faults}")
    return 1 if faults else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
