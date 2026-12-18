"""The cold transfer: the person's phone is rung straight into the caller's room.

No summary and no screening: whoever picks up is talking to the caller at once. The
caller hears hold music while it rings, the receptionist is silent, and a busy line, no
answer or a refused call gives the caller back to her. What it cannot tell is a
voicemail greeting from a person, which is why warm is the default.

`DirectTransfer` has the same surface as `warm_transfer.ScreenedTransfer` (await it, then
`outcome()`; `abort()` when the caller leaves), so the agent runs either the same way.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import AsyncIterator, Callable, Generator
from typing import Any

from livekit import api
from livekit.agents import get_job_context

from routing import TransferTarget
from transfer import TransferFailure, TransferOutcome, TransferSettings
from warm_transfer import BRIDGE_IDENTITY, bridge_without_screening

logger = logging.getLogger("tradecatch-transfer")

HOLD_MUSIC_VOLUME = 0.8


@contextlib.asynccontextmanager
async def hold_music(room: Any) -> AsyncIterator[None]:
    """LiveKit's hold music in `room` for as long as the block runs. Music that cannot
    play never stops a transfer."""
    from livekit.agents import AudioConfig, BackgroundAudioPlayer, BuiltinAudioClip

    player = BackgroundAudioPlayer()
    try:
        await player.start(room=room)
        player.play(AudioConfig(BuiltinAudioClip.HOLD_MUSIC, volume=HOLD_MUSIC_VOLUME), loop=True)
    except Exception:
        logger.warning("hold music unavailable; ringing without it", exc_info=True)
    try:
        yield
    finally:
        with contextlib.suppress(Exception):
            await player.aclose()


class DirectTransfer:
    """Ring `target` into the caller's room. Awaiting it never raises on a failed call."""

    mechanism = "bridge"

    def __init__(
        self,
        *,
        target: TransferTarget,
        settings: TransferSettings,
        caller_id: str | None,
        session: Any,
        music: Callable[[Any], Any] = hold_music,
    ) -> None:
        self.target = target
        self.failure: TransferFailure | None = None
        self.connected = False
        self._settings = settings
        self._caller_id = caller_id
        self._session = session
        self._music = music
        self._dial: asyncio.Task[TransferOutcome] | None = None
        self._done = False

    def done(self) -> bool:
        return self._done

    def abort(self, kind: str = "caller_left") -> None:
        """The caller is gone: stop ringing the person's phone."""
        if self._done:
            return
        self.failure = TransferFailure(kind)
        if self._dial is not None:
            self._dial.cancel()

    def __await__(self) -> Generator[Any, None, None]:
        return self._run().__await__()

    async def _run(self) -> None:
        job = get_job_context()
        # The receptionist neither hears the caller nor speaks over the music.
        self._set_audio(False)
        try:
            if self.failure is not None:
                return  # aborted before it started
            async with self._music(job.room):
                self._dial = asyncio.ensure_future(
                    bridge_without_screening(
                        number=self.target.number,
                        caller_id=self._caller_id,
                        settings=self._settings,
                        dialtone=False,
                    )
                )
                try:
                    outcome = await self._dial
                except asyncio.CancelledError:
                    if self.failure is None:  # this call itself was cancelled, not aborted
                        self.failure = TransferFailure("caller_left")
                        raise
                    return
            self.connected = outcome.connected
            self.failure = outcome.failure
        finally:
            self._done = True
            if not self.connected:
                await self._drop_leg(job)
                self._set_audio(True)

    async def _drop_leg(self, job: Any) -> None:
        """A phone must not go on ringing for a caller who is not there any more."""
        with contextlib.suppress(Exception):
            await job.api.room.remove_participant(
                api.RoomParticipantIdentity(room=job.room.name, identity=BRIDGE_IDENTITY)
            )

    def _set_audio(self, enabled: bool) -> None:
        for side in (self._session.input, self._session.output):
            with contextlib.suppress(Exception):
                side.set_audio_enabled(enabled)

    def outcome(self) -> TransferOutcome:
        if self.connected:
            return TransferOutcome(True, mechanism=self.mechanism)
        return TransferOutcome(
            False, self.failure or TransferFailure("provider_error"), mechanism=self.mechanism
        )
