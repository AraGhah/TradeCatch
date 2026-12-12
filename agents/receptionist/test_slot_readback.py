"""The receptionist's read-back of an appointment's day and time (pure, runs anywhere)."""

import unittest

from slot_readback import SlotTime, parse_label, slot_read_back

EN = "Thursday, December 3 at 1 PM"
EN_HALF = "Friday, January 9 at 10:30 AM"
FR = "jeudi 3 décembre à 13 h"
FR_HALF = "vendredi 9 janvier à 10 h 30"
FR_FIRST = "mardi 1er décembre à 8 h"


class ParseLabelTest(unittest.TestCase):
    def test_server_labels(self):
        self.assertEqual(parse_label(EN), SlotTime(3, 3, 12, 13, 0))
        self.assertEqual(parse_label(EN_HALF), SlotTime(4, 9, 1, 10, 30))
        self.assertEqual(parse_label(FR), SlotTime(3, 3, 12, 13, 0))
        self.assertEqual(parse_label(FR_HALF), SlotTime(4, 9, 1, 10, 30))
        self.assertEqual(parse_label(FR_FIRST), SlotTime(1, 1, 12, 8, 0))
        self.assertEqual(parse_label("Monday, December 7 at 12 PM").hour, 12)
        self.assertEqual(parse_label("Monday, December 7 at 12 AM").hour, 0)

    def test_not_a_label(self):
        self.assertIsNone(parse_label("tomorrow afternoon"))
        self.assertIsNone(parse_label(""))


class ReadBackTest(unittest.TestCase):
    def ok(self, label, *lines):
        self.assertTrue(slot_read_back(label, list(lines)), lines)

    def no(self, label, *lines):
        self.assertFalse(slot_read_back(label, list(lines)), lines)

    def test_english_read_backs(self):
        self.ok(EN, "Just to confirm: Thursday at 1 PM, at 24 Maple Street. Is that right?")
        self.ok(EN, "So that's Thursday, December 3rd, at one o'clock, correct?")
        self.ok(EN, "Okay, December 3 at 1 p.m. for the furnace, does that work?")
        self.ok(EN, "That's tomorrow, Thursday, at one?")
        self.ok(EN_HALF, "Friday at ten thirty, is that right?")
        self.ok(EN_HALF, "So Friday, January 9th at 10:30 AM?")
        self.ok(EN_HALF, "Friday, half past ten?")

    def test_french_read_backs(self):
        self.ok(FR, "Je confirme : jeudi à 13 h, au 24, rue des Érables. C'est bien ça?")
        self.ok(FR, "Donc jeudi le 3 décembre à treize heures, c'est bien ça?")
        self.ok(FR, "Ce serait jeudi à 1 h de l'après-midi, ça vous va?")
        self.ok(FR, "jeudi 13h, parfait?")
        self.ok(FR_HALF, "Vendredi à 10 h 30, c'est correct?")
        self.ok(FR_HALF, "Vendredi à dix heures et demie?")
        self.ok(FR_HALF, "vendredi 10h30?")
        self.ok(FR_FIRST, "Le 1er décembre à 8 h, c'est bien ça?")
        self.ok("lundi 7 décembre à 12 h", "Lundi midi, ça vous va?")

    def test_day_missing(self):
        self.no(EN, "Tomorrow at 1 PM, is that right?")
        self.no(FR, "Demain à 13 h, c'est bien ça?")
        self.no(FR, "Mercredi à 13 h?")  # the wrong day

    def test_hour_missing_or_wrong(self):
        self.no(EN, "So that's Thursday, December 3rd. Is that right?")
        self.no(EN, "Thursday at 2 PM?")
        self.no(FR, "Jeudi le 3 décembre, c'est bien ça?")
        self.no(FR, "Jeudi à 14 h?")
        # The day of the month is not the hour.
        self.no("Thursday, December 1 at 1 PM", "Thursday, December 1?")
        # Minutes matter: 10 is not 10:30.
        self.no(FR_HALF, "Vendredi à 10 h?")
        self.no(EN_HALF, "Friday at 10 AM?")

    def test_any_recent_line(self):
        self.ok(EN, "One moment.", "Thursday at 1 PM, at 24 Maple Street?")
        self.no(EN, "One moment.", "Is that right?")

    def test_unknown_label_is_not_judged(self):
        self.assertIsNone(slot_read_back("sometime soon", ["Thursday at 1 PM"]))


if __name__ == "__main__":
    unittest.main()
