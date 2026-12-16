"""Is phone booking on for a business number? One read-only GET, the same the agent makes
when it answers a call.

    TRADECATCH_BASE_URL, TRADECATCH_OPS_SECRET in the environment
    python check_booking_config.py +15145550100

Prints only booking and silence settings: no instructions, no phone lines, no secret.
Standard library only.
"""

from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):  # never carry the secret elsewhere
        return None


def main(argv: list[str]) -> int:
    base = os.environ.get("TRADECATCH_BASE_URL", "").rstrip("/")
    secret = os.environ.get("TRADECATCH_OPS_SECRET", "")
    if len(argv) != 1 or not base or not secret:
        print(__doc__)
        return 2
    if not base.startswith(("https://", "http://localhost", "http://127.0.0.1")):
        print("TRADECATCH_BASE_URL must be https (or a local server).")
        return 2
    url = f"{base}/api/receptionist/agent-config?{urllib.parse.urlencode({'number': argv[0]})}"
    request = urllib.request.Request(
        url, headers={"Authorization": f"Bearer {secret}", "X-Ops-Actor": "voice-optimization-skill"}
    )
    started = time.monotonic()
    try:
        with urllib.request.build_opener(_NoRedirect).open(request, timeout=15) as response:
            data = json.load(response)
    except urllib.error.HTTPError as error:
        print(f"agent-config answered {error.code}")
        return 1
    except (urllib.error.URLError, TimeoutError, ValueError) as error:
        print(f"agent-config failed: {type(error).__name__}")
        return 1
    took = time.monotonic() - started
    print(f"answered in {took:.1f}s (the agent gives up after 4 s per attempt)")
    if data.get("answering") is False:
        print(f"the receptionist is OFF for this number: {data.get('reason')}")
        return 1
    config = data.get("config") or {}
    print(f"bookingEnabled: {config.get('bookingEnabled')}")
    print(f"silence check-in seconds: {(config.get('silence') or {}).get('checkInSeconds')}")
    print(f"timezone: {config.get('timezone')}")
    if not config.get("bookingEnabled"):
        print("Turn on phone booking in the receptionist settings (needs the Professional plan).")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
