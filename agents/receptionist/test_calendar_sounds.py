"""Mouse clicks during calendar lookups: they play only while a calendar request runs,
and stop when it finishes, fails or is interrupted."""

from __future__ import annotations

import array
import asyncio
import random
import unittest

import calendar_sounds as S
from calendar_sounds import CalendarSounds, click, click_chunks, click_events
from test_agent_flow import FlowCase

FRAME = S.SAMPLE_RATE * S.FRAME_MS // 1000


def samples(chunk: bytes) -> array.array:
    return array.array("h", chunk)


class FakeHandle:
    def __init__(self) -> None:
        self.stopped = False

    def stop(self) -> None:
        self.stopped = True


class FakePlayer:
    def __init__(self, fail_start: bool = False) -> None:
        self.fail_start = fail_start
        self.started_with = None
        self.played: list[FakeHandle] = []
        self.closed = False

    async def start(self, *, room):
        if self.fail_start:
            raise RuntimeError("no room")
        self.started_with = room

    def play(self, audio):
        handle = FakeHandle()
        self.played.append(handle)
        return handle

    async def aclose(self):
        self.closed = True


class SoundTests(unittest.TestCase):
    def test_a_click_is_short_and_quiet(self):
        rng = random.Random(1)
        press = click(rng)
        release = click(rng, release=True)
        self.assertLess(len(press) / S.SAMPLE_RATE, 0.012, "a click, not a noise")
        self.assertLess(len(release), len(press))
        self.assertLessEqual(max(abs(v) for v in press), S.CLICK_PEAK)
        self.assertLess(max(abs(v) for v in release), max(abs(v) for v in press))

    def test_clicks_come_as_press_and_release_with_human_pauses(self):
        events = click_events(random.Random(2))
        first = [next(events) for _ in range(40)]
        self.assertFalse(first[0][1], "starts with a press")
        for (gap, release) in first:
            if release:
                self.assertTrue(S.RELEASE_AFTER[0] <= gap <= S.RELEASE_AFTER[1])
            else:
                self.assertLessEqual(gap, max(S.CLICK_GAP[1], S.FIRST_CLICK_AFTER[1]))

    def test_frames_are_20ms_mono_pcm_mostly_silent_with_clicks(self):
        chunks = click_chunks(random.Random(3))
        frames = [samples(next(chunks)) for _ in range(250)]  # five seconds
        self.assertTrue(all(len(f) == FRAME for f in frames))
        loud = [f for f in frames if max(abs(v) for v in f) > 500]
        self.assertGreater(len(loud), 3, "several clicks in five seconds")
        self.assertLess(len(loud), len(frames) / 3, "silence between clicks")
        peak = max(max(abs(v) for v in f) for f in frames)
        self.assertLess(peak, 32767 * 0.8, "never clipped")

    def test_the_first_click_is_not_instant_but_soon(self):
        chunks = click_chunks(random.Random(4))
        first_loud = next(i for i in range(100) if max(map(abs, samples(next(chunks)))) > 200)
        self.assertGreaterEqual(first_loud * S.FRAME_MS / 1000, S.FIRST_CLICK_AFTER[0] - 0.02)
        self.assertLessEqual(first_loud * S.FRAME_MS / 1000, S.FIRST_CLICK_AFTER[1] + 0.03)

    def test_settings(self):
        self.assertTrue(S.enabled({}))
        self.assertFalse(S.enabled({"AGENT_CALENDAR_SOUNDS": "off"}))
        self.assertEqual(S.volume({}), S.DEFAULT_VOLUME)
        self.assertEqual(S.volume({"AGENT_CALENDAR_VOLUME": "0.2"}), 0.2)
        self.assertEqual(S.volume({"AGENT_CALENDAR_VOLUME": "5"}), S.DEFAULT_VOLUME)
        self.assertIsNone(CalendarSounds.create({"AGENT_CALENDAR_SOUNDS": "off"}))


class SoundsControllerTests(unittest.IsolatedAsyncioTestCase):
    async def test_nothing_plays_before_the_track_is_published(self):
        player = FakePlayer()
        sounds = CalendarSounds(player)
        sounds.begin()
        sounds.end()
        self.assertEqual(player.played, [])

    async def test_overlapping_lookups_share_one_sound_and_stop_at_the_last(self):
        player = FakePlayer()
        sounds = CalendarSounds(player)
        await sounds.start("room")
        sounds.begin()
        sounds.begin()
        self.assertEqual(len(player.played), 1)
        sounds.end()
        self.assertFalse(player.played[0].stopped)
        sounds.end()
        self.assertTrue(player.played[0].stopped)
        self.assertFalse(sounds.playing)

    async def test_a_player_that_cannot_start_leaves_lookups_silent(self):
        sounds = CalendarSounds(FakePlayer(fail_start=True))
        self.assertFalse(await sounds.start("room"))
        sounds.begin()
        sounds.end()  # no exception

    async def test_close_stops_and_closes(self):
        player = FakePlayer()
        sounds = CalendarSounds(player)
        await sounds.start("room")
        sounds.begin()
        await sounds.aclose()
        self.assertTrue(player.played[0].stopped)
        self.assertTrue(player.closed)


class AgentLookupSoundTests(FlowCase):
    async def asyncSetUp(self):
        await super().asyncSetUp()
        self.player = FakePlayer()
        self.sounds = CalendarSounds(self.player)
        await self.sounds.start("room")
        self.agent.calendar_sounds = self.sounds
        self.heard_during: list[int] = []
        original = self.client.availability

        async def availability(body):
            # What the caller hears while the calendar is being read.
            self.heard_during.append(len(self.player.played))
            self.assertTrue(self.sounds.playing)
            return await original(body)

        self.client.availability = availability

    async def test_clicks_play_during_a_real_lookup_and_stop_after(self):
        await self.agent.check_availability(None)
        self.assertEqual(self.heard_during, [1])
        self.assertTrue(self.player.played[0].stopped)
        self.assertFalse(self.sounds.playing)

    async def test_no_clicks_when_no_calendar_is_read(self):
        # The answer comes from memory (asked moments ago): no lookup, no clicks.
        await self.agent.check_availability(None)
        await self.agent.check_availability(None)
        self.assertEqual(len(self.player.played), 1)

    async def test_clicks_stop_when_the_lookup_fails(self):
        async def boom(body):
            self.assertTrue(self.sounds.playing)
            raise RuntimeError("calendar down")

        self.client.availability = boom
        with self.assertRaises(RuntimeError):
            await self.agent.check_availability(None)
        self.assertTrue(self.player.played[0].stopped)

    async def test_clicks_stop_when_the_caller_interrupts(self):
        started = asyncio.Event()

        async def hang(body):
            started.set()
            await asyncio.sleep(30)

        self.client.availability = hang
        task = asyncio.create_task(self.agent.check_availability(None))
        await started.wait()
        self.assertTrue(self.sounds.playing)
        task.cancel()
        with self.assertRaises(asyncio.CancelledError):
            await task
        self.assertTrue(self.player.played[0].stopped)
        self.assertFalse(self.sounds.playing)

    async def test_other_waits_make_no_clicks(self):
        async with self.agent._working(None, "other"):
            self.assertFalse(self.sounds.playing)
        async with self.agent._working(None, "booking"):
            self.assertTrue(self.sounds.playing)
        self.assertFalse(self.sounds.playing)


if __name__ == "__main__":
    unittest.main()
