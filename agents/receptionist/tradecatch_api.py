"""HTTP client for TradeCatch's receptionist endpoints (aiohttp, no LiveKit imports).

Same trust model as before: bearer `TRADECATCH_OPS_SECRET` plus
`X-Ops-Actor: livekit-agent`, and the dialed number picks the business on the
server. Request and response bodies can contain caller speech, so they are never
logged here; only the endpoint, status and call id are.

Every method returns None on failure instead of raising, because a live call
must always get an answer it can speak.
"""

from __future__ import annotations

import asyncio
import logging
import os
from typing import Any, Mapping

import aiohttp

logger = logging.getLogger("tradecatch-api")

CONFIG_TIMEOUT_SECONDS = 4.0
AVAILABILITY_TIMEOUT_SECONDS = 9.0
BOOK_TIMEOUT_SECONDS = 9.0
REPORT_TIMEOUT_SECONDS = 10.0

REPORT_ATTEMPTS = 3
# One retry: the caller hears ringing meanwhile, so the total stays a few seconds.
CONFIG_ATTEMPTS = 2
BOOK_ATTEMPTS = 2
# A lookup only reads the calendar, so a dropped connection or a 5xx (a cold
# server, a Worker restart) is retried once instead of telling the caller the
# calendar is down. The server answers within its own 7 s budget.
AVAILABILITY_ATTEMPTS = 2
AVAILABILITY_BUDGET_SECONDS = 12.0
RETRY_PAUSE_SECONDS = 1.0
# The longest a caller waits in silence on one booking-type tool, retries included.
LIVE_TOOL_BUDGET_SECONDS = 10.0
# A retry needs at least this long to be worth making.
MIN_RETRY_SECONDS = 3.0


def _seconds(name: str, default: float) -> float:
    try:
        value = float(os.environ.get(name, ""))
    except ValueError:
        return default
    return value if 1.0 <= value <= 60.0 else default


class TradeCatchClient:
    def __init__(
        self,
        base_url: str,
        secret: str,
        *,
        session: aiohttp.ClientSession | None = None,
        retry_pause: float = RETRY_PAUSE_SECONDS,
    ) -> None:
        self._base = base_url.rstrip("/")
        self._headers = {
            "Authorization": f"Bearer {secret}",
            "X-Ops-Actor": "livekit-agent",
        }
        self._session = session
        self._retry_pause = retry_pause

    @classmethod
    def from_env(cls) -> "TradeCatchClient | None":
        base = os.environ.get("TRADECATCH_BASE_URL", "").strip()
        secret = os.environ.get("TRADECATCH_OPS_SECRET", "").strip()
        if not base or not secret:
            logger.error("TRADECATCH_BASE_URL / TRADECATCH_OPS_SECRET are not set")
            return None
        return cls(base, secret)

    async def _request(
        self,
        method: str,
        path: str,
        *,
        timeout: float,
        params: Mapping[str, str] | None = None,
        json: Mapping[str, Any] | None = None,
    ) -> tuple[int, dict[str, Any]] | None:
        """One attempt. (status, body) or None when nothing usable came back."""
        owned = self._session is None
        session = self._session or aiohttp.ClientSession()
        try:
            async with session.request(
                method,
                f"{self._base}{path}",
                params=params,
                json=json,
                headers=self._headers,
                allow_redirects=False,
                timeout=aiohttp.ClientTimeout(total=timeout),
            ) as res:
                try:
                    body = await res.json(content_type=None)
                except Exception:
                    body = {}
                return res.status, body if isinstance(body, dict) else {}
        except asyncio.CancelledError:
            raise
        except Exception as err:
            logger.warning("%s %s failed: %s", method, path, type(err).__name__)
            return None
        finally:
            if owned:
                await session.close()

    async def _post(
        self,
        path: str,
        body: Mapping[str, Any],
        *,
        timeout: float,
        attempts: int,
        budget: float | None = None,
    ) -> dict[str, Any] | None:
        """POST with retries on network errors and 5xx. A 4xx is final.

        `budget`: the most the caller may wait in total, retries included. A retry only
        starts when enough of it is left for a real attempt, so a slow server costs the
        caller one timeout, never two back to back.
        """
        loop = asyncio.get_running_loop()
        started = loop.time()
        for attempt in range(1, attempts + 1):
            limit = timeout
            if budget is not None:
                left = budget - (loop.time() - started)
                if attempt > 1 and left < MIN_RETRY_SECONDS:
                    logger.warning("%s: no time left for a retry", path)
                    return None
                limit = max(1.0, min(timeout, left))
            answer = await self._request("POST", path, timeout=limit, json=body)
            if answer is not None:
                status, data = answer
                if status == 200 and data.get("ok") is True:
                    return data
                if status < 500:
                    logger.error("%s returned %s", path, status)
                    return None
                logger.warning("%s returned %s", path, status)
            if attempt < attempts:
                await asyncio.sleep(self._retry_pause * attempt)
        return None

    # -- endpoints ------------------------------------------------------

    async def fetch_business_config(
        self, number: str, caller: str | None = None
    ) -> dict[str, Any] | None:
        """The business's config, or None. Without it the call gets the safe fallback
        prompt with no transfers and no booking, so a network error or a 5xx (a cold
        server, a slow database) is retried once. A 4xx is final: an unknown number
        must not be answered as anyone else."""
        timeout = _seconds("AGENT_CONFIG_TIMEOUT_SECONDS", CONFIG_TIMEOUT_SECONDS)
        for attempt in range(1, CONFIG_ATTEMPTS + 1):
            answer = await self._request(
                "GET",
                "/api/receptionist/agent-config",
                timeout=timeout,
                # The caller ID lets TradeCatch apply the owner's personal-contacts
                # policy server-side; only the decision comes back, never the list.
                params={"number": number, **({"from": caller} if caller else {})},
            )
            if answer is not None:
                status, data = answer
                if status == 200:
                    if data.get("answering") is False:
                        # The owner switched the receptionist off: no config, no conversation.
                        # Only the wording to read out and the fact itself are passed on.
                        policy = data.get("callerPolicy")
                        return {
                            "answering": False,
                            "callerPolicy": policy if isinstance(policy, dict) else None,
                        }
                    config = data.get("config")
                    return config if isinstance(config, dict) else None
                if status < 500:
                    logger.error("agent-config returned %s", status)
                    return None
                logger.warning("agent-config returned %s (attempt %d)", status, attempt)
            if attempt < CONFIG_ATTEMPTS:
                await asyncio.sleep(self._retry_pause * attempt)
        logger.error("agent-config unavailable after %d attempts", CONFIG_ATTEMPTS)
        return None

    async def availability(self, body: Mapping[str, Any]) -> dict[str, Any] | None:
        data = await self._post(
            "/api/receptionist/agent/availability",
            body,
            timeout=_seconds("AGENT_AVAILABILITY_TIMEOUT_SECONDS", AVAILABILITY_TIMEOUT_SECONDS),
            attempts=AVAILABILITY_ATTEMPTS,
            budget=AVAILABILITY_BUDGET_SECONDS,
        )
        result = data.get("availability") if data else None
        return result if isinstance(result, dict) else None

    async def book(self, body: Mapping[str, Any]) -> dict[str, Any] | None:
        # The server books with an idempotency key, so retrying cannot double-book.
        data = await self._post(
            "/api/receptionist/agent/book",
            body,
            timeout=_seconds("AGENT_BOOK_TIMEOUT_SECONDS", BOOK_TIMEOUT_SECONDS),
            attempts=BOOK_ATTEMPTS,
            budget=LIVE_TOOL_BUDGET_SECONDS,
        )
        result = data.get("booking") if data else None
        return result if isinstance(result, dict) else None

    async def appointments(self, body: Mapping[str, Any]) -> dict[str, Any] | None:
        """find / move / cancel an existing appointment, or text the caller.

        A retry is safe: moving to the same time again is a no-op, a canceled
        appointment stays canceled, and each text has a fixed id on the server."""
        data = await self._post(
            "/api/receptionist/agent/appointments",
            body,
            timeout=_seconds("AGENT_BOOK_TIMEOUT_SECONDS", BOOK_TIMEOUT_SECONDS),
            attempts=BOOK_ATTEMPTS,
            budget=LIVE_TOOL_BUDGET_SECONDS,
        )
        result = data.get("result") if data else None
        return result if isinstance(result, dict) else None

    async def report(self, body: Mapping[str, Any]) -> bool:
        # Repeating a report is harmless: the server finalizes each call once.
        data = await self._post(
            "/api/receptionist/agent/report",
            body,
            timeout=REPORT_TIMEOUT_SECONDS,
            attempts=REPORT_ATTEMPTS,
        )
        return bool(data and data.get("recorded"))
