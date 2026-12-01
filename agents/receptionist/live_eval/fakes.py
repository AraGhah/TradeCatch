"""A stand-in for the TradeCatch server, for local evaluation only (nothing reaches production).

Availability returns two fixed openings and bookings are recorded. Failure modes:
`book_fails` (the client's None after a timeout or a 5xx), `slow_seconds` (each call waits
this long first, as a slow server would), `availability_fails` (no answer at all).
"""

from __future__ import annotations

import asyncio
from typing import Any

OFFERS = [
    {"option": 1, "startAt": "2026-11-03T14:00:00.000Z", "label": "mardi 3 novembre à 9 h", "labelEn": "Tuesday, November 3 at 9 a.m."},
    {"option": 2, "startAt": "2026-11-03T18:00:00.000Z", "label": "mardi 3 novembre à 13 h", "labelEn": "Tuesday, November 3 at 1 p.m."},
]


class FakeTradeCatch:
    def __init__(
        self,
        book_fails: bool = False,
        slow_seconds: float = 0.0,
        availability_fails: bool = False,
    ):
        self.availability_calls: list[dict] = []
        self.book_calls: list[dict] = []
        self.reports: list[dict] = []
        self.book_fails = book_fails
        self.slow_seconds = slow_seconds
        self.availability_fails = availability_fails

    async def _wait(self) -> None:
        if self.slow_seconds > 0:
            await asyncio.sleep(self.slow_seconds)

    async def availability(self, body: dict[str, Any]) -> dict[str, Any] | None:
        self.availability_calls.append(body)
        await self._wait()
        if self.availability_fails:
            return None
        en = body.get("language") == "en"
        return {
            "ok": True,
            "timezone": "America/Toronto",
            "serviceId": "svc_1",
            "serviceName": "Estimation",
            "matchesRequest": True,
            "offers": [{**o, "label": o["labelEn"] if en else o["label"]} for o in OFFERS],
        }

    async def book(self, body: dict[str, Any]) -> dict[str, Any] | None:
        self.book_calls.append(body)
        await self._wait()
        if self.book_fails:
            return None  # what the client returns after a timeout or a 5xx
        offer = next((o for o in OFFERS if o["startAt"] == body.get("startAt")), OFFERS[0])
        en = body.get("language") == "en"
        return {
            "status": "confirmed",
            "appointmentId": "apt_eval",
            "startAt": offer["startAt"],
            "label": offer["labelEn"] if en else offer["label"],
        }

    async def appointments(self, body: dict[str, Any]) -> dict[str, Any]:
        return {"status": "none", "appointments": []}

    async def report(self, body: dict[str, Any]) -> bool:
        self.reports.append(body)
        return True
