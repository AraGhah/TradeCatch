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

# The report is the owner's only trace of the call, and nobody is waiting on the line any
# more: a server restart, a deploy or a database pause is waited out (about a minute of
# pauses, at most REPORT_BUDGET_SECONDS). agent.py keeps the process alive longer than this.
REPORT_PAUSES_SECONDS = (1.0, 2.0, 4.0, 8.0, 15.0, 30.0)
REPORT_BUDGET_SECONDS = 110.0
# A 404 can come from a server whose business list is still loading. Asked again this often.
REPORT_NOT_FOUND_RETRIES = 3
# What is known so far, sent during the call. Never worth holding anything up.
DRAFT_TIMEOUT_SECONDS = 5.0
# This many "not found" in a row: a web server without drafts. Stop asking on this call.
DRAFT_REFUSALS = 2
BOOK_ATTEMPTS = 2
# A lookup only reads the calendar, so a dropped connection or a 5xx (a cold
# server, a Worker restart) is retried once instead of telling the caller the
# calendar is down. The server answers within its own 7 s budget.
AVAILABILITY_ATTEMPTS = 2
AVAILABILITY_BUDGET_SECONDS = 12.0
RETRY_PAUSE_SECONDS = 1.0
# Before the one extra read of a 404 settings answer (a cold server's empty cache).
NOT_FOUND_RETRY_PAUSE_SECONDS = 0.5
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
        self._draft_refusals = 0
        # HTTP status of the last settings read that got an answer (None: no answer).
        self._config_status: int | None = None
        # This client is scoped to one call. Only transient failures may be
        # checked again if the caller later asks for a person.
        self.config_retryable = False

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
        """The business's settings for the dialed number, read once more after a 404.

        A Worker instance that starts while another request is loading the profiles
        answers from an empty cache: 404 for a line that exists. On 2026-12-18 15:11 that
        answered a real call with the default settings ("Bonjour, ici Lucie" instead of
        the business's Sophie). The second read asks for the same number only, so it can
        never return another business's settings.
        """
        config = await self._read_business_config(number, caller)
        if config is None and self._config_status == 404:
            logger.warning("agent-config returned 404; reading it once more")
            await asyncio.sleep(min(self._retry_pause, NOT_FOUND_RETRY_PAUSE_SECONDS))
            config = await self._read_business_config(number, caller)
        return config

    async def _read_business_config(
        self, number: str, caller: str | None = None
    ) -> dict[str, Any] | None:
        """Keep a slow first read alive while retrying within the original ring budget.

        Two serial four-second timeouts lose every response that takes five seconds.
        Only overlap reads of this exact number and caller. A 4xx never starts a retry.
        """
        self.config_retryable = False
        self._config_status = None
        timeout = _seconds("AGENT_CONFIG_TIMEOUT_SECONDS", CONFIG_TIMEOUT_SECONDS)
        budget = 2 * timeout + self._retry_pause
        params = {"number": number, **({"from": caller} if caller else {})}

        async def read():
            return await self._request(
                "GET", "/api/receptionist/agent-config", timeout=budget, params=params
            )

        first = asyncio.create_task(read())
        pending = {first}
        try:
            async with asyncio.timeout(budget):
                done, _ = await asyncio.wait(pending, timeout=timeout)
                if done:
                    result = first.result()
                    if result is not None and result[0] < 500:
                        self._config_status = result[0]
                        return self._parse_config(*result)
                    pending.clear()
                    await asyncio.sleep(self._retry_pause)
                retry = asyncio.create_task(read())
                pending.add(retry)
                done, _ = await asyncio.wait(pending, return_when=asyncio.FIRST_COMPLETED)
                order = (first, retry) if first in done else (retry, first)
                for task in order:
                    if task not in pending:
                        continue
                    result = await task
                    if result is None or result[0] >= 500:
                        continue
                    # A concurrent Worker read can skip an in-flight profile
                    # load and see an empty cache. Let the original read finish.
                    if task is retry and result[0] == 404 and first in pending and first not in done:
                        continue
                    self._config_status = result[0]
                    return self._parse_config(*result)
        except TimeoutError:
            pass
        finally:
            for task in pending:
                task.cancel()
            await asyncio.gather(*pending, return_exceptions=True)
        self.config_retryable = True
        logger.error("agent-config unavailable after two attempts")
        return None

    @staticmethod
    def _parse_config(status: int, data: dict[str, Any]) -> dict[str, Any] | None:
        if status != 200:
            logger.error("agent-config returned %s", status)
            return None
        if data.get("answering") is False:
            policy = data.get("callerPolicy")
            return {
                "answering": False,
                "callerPolicy": policy if isinstance(policy, dict) else None,
            }
        config = data.get("config")
        return config if isinstance(config, dict) else None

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
        """The finished call. Repeating a report is harmless: the server finalizes each
        call once. Retried until it is taken or REPORT_BUDGET_SECONDS is spent."""
        path = "/api/receptionist/agent/report"
        loop = asyncio.get_running_loop()
        started = loop.time()
        not_found = 0
        for pause in (*REPORT_PAUSES_SECONDS, None):
            left = REPORT_BUDGET_SECONDS - (loop.time() - started)
            if left < 1.0:
                break
            answer = await self._request(
                "POST", path, timeout=min(REPORT_TIMEOUT_SECONDS, left), json=body
            )
            if answer is not None:
                status, data = answer
                if status == 200 and data.get("ok") is True:
                    return bool(data.get("recorded"))
                logger.warning("%s returned %s", path, status)
                not_found += status == 404
                worth_repeating = status >= 500 or status in (408, 429) or status == 200
                if not worth_repeating and not (
                    status == 404 and not_found <= REPORT_NOT_FOUND_RETRIES
                ):
                    logger.error("%s refused the report (%s)", path, status)
                    return False
            if pause is not None:
                await asyncio.sleep(pause * self._retry_pause / RETRY_PAUSE_SECONDS)
        logger.error("%s: no usable answer after every attempt", path)
        return False

    @property
    def drafts_supported(self) -> bool:
        return self._draft_refusals < DRAFT_REFUSALS

    async def draft(self, body: Mapping[str, Any]) -> bool:
        """What is known of a call still in progress, kept by the server in case this
        process dies before the report. One attempt: the next draft says more anyway."""
        path = "/api/receptionist/agent/draft"
        answer = await self._request("POST", path, timeout=DRAFT_TIMEOUT_SECONDS, json=body)
        if answer is None:
            return False
        status, data = answer
        self._draft_refusals = self._draft_refusals + 1 if status == 404 else 0
        if status != 200:
            logger.warning("%s returned %s", path, status)
        return status == 200 and bool(data.get("saved"))
