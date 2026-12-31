"""Repeated sentences in one reply are not spoken twice (pure, runs anywhere)."""

import asyncio
import unittest

from spoken_text import RepeatFilter, without_repeats

DOUBLED = (
    "Pour mardi 3 novembre, j’ai 9 h ou 13 h. Lequel vous conviendrait?"
    "Pour mardi 3 novembre, j’ai 9 h ou 13 h. Lequel vous conviendrait?"
)


def run(chunks, already=()):
    async def collect():
        async def source():
            for chunk in chunks:
                yield chunk

        return [c async for c in without_repeats(source(), already=already)]

    return asyncio.run(collect())


def chunked(text, size):
    return [text[i : i + size] for i in range(0, len(text), size)]


class RepeatFilterTests(unittest.TestCase):
    def test_a_reply_generated_twice_is_said_once(self):
        for size in (1, 3, 7, 50, len(DOUBLED)):
            with self.subTest(size=size):
                said = "".join(run(chunked(DOUBLED, size)))
                self.assertEqual(said, "Pour mardi 3 novembre, j’ai 9 h ou 13 h. Lequel vous conviendrait?")

    def test_a_normal_reply_is_unchanged(self):
        text = "D’accord. J’ai 3450, boulevard René-Lévesque Ouest, appartement 12, à Montréal. Est-ce exact?"
        for size in (1, 4, 100):
            with self.subTest(size=size):
                self.assertEqual("".join(run(chunked(text, size))), text)

    def test_the_first_sentence_streams_without_waiting_for_its_end(self):
        repeats = RepeatFilter()
        self.assertEqual(repeats.feed("Je regarde"), "Je regarde")
        self.assertEqual(repeats.feed(" les dispo"), " les dispo")
        self.assertEqual(repeats.feed("nibilités. Pour"), "nibilités. ")
        self.assertEqual(repeats.feed(" mardi"), "")  # held until the sentence is whole
        self.assertEqual(repeats.feed(" j’ai 9 h. "), "Pour mardi j’ai 9 h. ")

    def test_short_repeats_and_numbers_are_kept(self):
        self.assertEqual("".join(run(["Oui. Oui. Merci."])), "Oui. Oui. Merci.")
        self.assertEqual("".join(run(["Le 3.5 est noté. Le 3.5 aussi."])), "Le 3.5 est noté. Le 3.5 aussi.")

    def test_a_question_asked_before_the_save_is_not_asked_again_after_it(self):
        # latency_bench, 2026-12-28: the same question on each side of record_details.
        before = ["Thanks for confirming. What day and time of day would work best for a visit?"]
        again = "What day and time of day would work best for a visit?"
        for size in (1, 5, 100):
            with self.subTest(size=size):
                self.assertEqual("".join(run(chunked(again, size), before)), "")
                self.assertEqual("".join(run(chunked("Great. " + again, size), before)), "Great. ")

    def test_a_different_question_after_the_save_is_said_whole(self):
        before = ["Thanks. What day would work best?"]
        for text in ("What day would work best for the electrician?", "What is the address?", "What"):
            for size in (1, 100):
                with self.subTest(text=text, size=size):
                    self.assertEqual("".join(run(chunked(text, size), before)), text)

    def test_timed_text_is_passed_through(self):
        class Timed(str):
            pass

        chunks = [Timed("Bonjour, ici Lucie. "), Timed("Bonjour, ici Lucie. ")]
        self.assertEqual(run(chunks), chunks)

    def test_drops_are_reported(self):
        dropped = []

        async def go():
            async def source():
                yield DOUBLED

            return [c async for c in without_repeats(source(), dropped.append)]

        asyncio.run(go())
        self.assertEqual(dropped, [2])


if __name__ == "__main__":
    unittest.main()
