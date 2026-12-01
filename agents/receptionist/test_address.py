"""Addresses as callers say them, in Québec French and English (pure, runs anywhere)."""

import unittest

from address import (
    Address,
    canonical_city,
    canonical_street,
    caller_agreed,
    caller_amended,
    caller_denied,
    caller_objected,
    heard,
    keyterms,
    merge,
    normalize_postal,
    normalize_street_number,
    numbers_in,
    parse_free_text,
    parse_parts,
    readback_complete,
    readback_heard,
    unheard_parts,
)


class SpokenNumberTests(unittest.TestCase):
    def test_civic_numbers_said_every_way_callers_say_them(self):
        cases = {
            "1230": "1230",
            "douze cent trente": "1230",
            "douze trente": "1230",
            "mille deux cent trente": "1230",
            "twelve thirty": "1230",
            "one two three zero": "1230",
            "un deux trois zéro": "1230",
            "twelve oh five": "1205",
            "quatre-vingt-douze": "92",
            "soixante-douze": "72",
            "soixante et onze": "71",
            "vingt et un": "21",
            "deux cent un": "201",
            "trois mille cinq cents": "3500",
            "1230 A": "1230A",
            # How the model writes a "douze trente" it heard (seen in a live run).
            "12 30": "1230",
            "1 2 3 0": "1230",
            "45 20 B": "4520B",
        }
        for said, digits in cases.items():
            with self.subTest(said=said):
                self.assertEqual(normalize_street_number(said)[0], digits)

    def test_quebec_unit_dash_civic_number(self):
        self.assertEqual(normalize_street_number("4-1230"), ("1230", "4"))

    def test_something_that_is_not_a_number_is_refused(self):
        self.assertEqual(normalize_street_number("rue Principale"), (None, None))

    def test_numbers_are_found_in_a_sentence(self):
        self.assertIn("1230", numbers_in("C'est au douze trente, rue Saint-Denis"))
        self.assertIn("1230", numbers_in("it's twelve thirty Main Street"))
        self.assertIn("1230", numbers_in("C'est au 12 30 rue Saint-Denis"))


class PostalCodeTests(unittest.TestCase):
    def test_spelled_and_written_postal_codes(self):
        cases = {
            "H2X 1Y4": "H2X 1Y4",
            "h2x1y4": "H2X 1Y4",
            "H2X-1Y4": "H2X 1Y4",
            "H deux X un Y quatre": "H2X 1Y4",
            "hache deux x un i grec quatre": "H2X 1Y4",
            "aitch two ex one why four": "H2X 1Y4",
            "J4B 5Z9": "J4B 5Z9",
        }
        for said, code in cases.items():
            with self.subTest(said=said):
                self.assertEqual(normalize_postal(said), code)

    def test_letters_canada_post_never_uses_are_refused(self):
        for bad in ("D2X 1Y4", "H2X 1O4", "W2X 1Y4", "H2X 1Y", "12345"):
            with self.subTest(bad=bad):
                self.assertIsNone(normalize_postal(bad))


class QuebecNameTests(unittest.TestCase):
    def test_streets_get_their_official_spelling(self):
        cases = {
            "rue St-Denis": "rue Saint-Denis",
            "rue st denis": "rue Saint-Denis",
            "boul rene levesque o": "boulevard René-Lévesque Ouest",
            "boul. St-Laurent": "boulevard Saint-Laurent",
            "av du mont royal": "avenue du Mont-Royal",
            "chemin de la cote des neiges": "chemin de la Côte-des-Neiges",
            "chemin de la côte-ste-catherine": "chemin de la Côte-Sainte-Catherine",
            "rue Ste-Catherine O": "rue Sainte-Catherine Ouest",
            "rue de l'église": "rue de l'Église",
            "rue Jean Talon est": "rue Jean-Talon Est",
            "boulevard pie ix": "boulevard Pie-IX",
            "main st": "Main Street",
            "rue des pins": "rue des Pins",
        }
        for said, official in cases.items():
            with self.subTest(said=said):
                self.assertEqual(canonical_street(said), official)

    def test_cities_get_their_official_spelling(self):
        self.assertEqual(canonical_city("montreal"), "Montréal")
        self.assertEqual(canonical_city("ste therese"), "Sainte-Thérèse")
        self.assertEqual(canonical_city("st jean sur richelieu"), "Saint-Jean-sur-Richelieu")
        self.assertEqual(canonical_city("trois rivieres"), "Trois-Rivières")
        # An unknown town keeps the caller's words, tidied, never a guess.
        self.assertEqual(canonical_city("petite-nation"), "Petite-Nation")

    def test_keyterms_fit_the_speech_to_text_limits(self):
        terms = keyterms("Montréal")
        self.assertEqual(terms[0], "Montréal")
        self.assertIn("René-Lévesque", terms)

    def test_the_terms_sent_to_the_recogniser_cover_streets_and_cities(self):
        from urllib.parse import quote

        from voice import MAX_KEYTERM_QUERY_BYTES, MAX_KEYTERMS, stt_extra

        sent = stt_extra({}, keyterms())["keyterm"]
        # LiveKit Inference refused the session outright (Deepgram 400) with about
        # 1.38 KB of key terms in the URL and accepted 1.26 KB (measured 2026-12-01).
        size = sum(len("&keyterm=") + len(quote(t, safe="")) for t in sent)
        self.assertLessEqual(size, MAX_KEYTERM_QUERY_BYTES)
        self.assertLess(size, 1200)
        self.assertLessEqual(len(sent), MAX_KEYTERMS)
        for term in ("René-Lévesque", "Saint-Laurent", "Sainte-Catherine", "Montréal", "Québec", "Trois-Rivières"):
            self.assertIn(term, sent)
        self.assertEqual(stt_extra({"AGENT_STT_KEYTERMS": "off"}, keyterms()), {"numerals": True})


class ParseTests(unittest.TestCase):
    def test_a_full_quebec_address_in_one_line(self):
        a = parse_free_text("1230 rue St-Denis, app. 4, Montréal, QC H2X 1Y4")
        self.assertEqual(
            a,
            Address("1230", "rue Saint-Denis", "4", "Montréal", "QC", "H2X 1Y4"),
        )
        # Same one-line shape as the server's checkServiceAddress.
        self.assertEqual(a.formatted(), "1230 rue Saint-Denis, #4, Montréal, QC H2X 1Y4")

    def test_unit_first_civic_number_and_no_commas(self):
        a = parse_free_text("4-1230 rue St-Denis Montréal")
        self.assertEqual((a.unit, a.street_number, a.city, a.province), ("4", "1230", "Montréal", "QC"))

    def test_an_ontario_address_keeps_its_province(self):
        a = parse_free_text("55 Main St, Ottawa, ON K1A 0B1")
        self.assertEqual((a.street_name, a.province, a.postal_code), ("Main Street", "ON", "K1A 0B1"))

    def test_parts_heard_separately(self):
        parsed = parse_parts(
            street_number="douze trente",
            street_name="rue st denis",
            unit="app 4",
            city="montreal",
            postal_code="H deux X un Y quatre",
        )
        self.assertEqual(parsed.problems, {})
        self.assertEqual(parsed.address.formatted(), "1230 rue Saint-Denis, #4, Montréal, QC H2X 1Y4")

    def test_the_number_inside_the_street_name_is_taken_out(self):
        parsed = parse_parts(street_name="1230 rue Saint-Denis", city="Laval")
        self.assertEqual((parsed.address.street_number, parsed.address.street_name), ("1230", "rue Saint-Denis"))

    def test_a_bad_part_is_named_and_the_rest_is_kept(self):
        parsed = parse_parts(street_number="12", street_name="rue des Pins", postal_code="H2X 1O4")
        self.assertIn("postal_code", parsed.problems)
        self.assertEqual(parsed.address.street(), "12 rue des Pins")
        self.assertIsNone(parsed.address.postal_code)

    def test_no_city_means_no_province_and_nothing_is_guessed(self):
        parsed = parse_parts(street_number="12", street_name="rue des Pins")
        self.assertEqual(parsed.address.missing(), ["city", "province"])

    def test_an_unknown_town_needs_the_province_or_postal_code(self):
        parsed = parse_parts(street_number="12", street_name="rue Principale", city="Petite-Nation")
        self.assertEqual(parsed.address.missing(), ["province"])
        parsed = parse_parts(
            street_number="12", street_name="rue Principale", city="Petite-Nation", postal_code="J0V 1A0"
        )
        self.assertTrue(parsed.address.complete)


class MergeTests(unittest.TestCase):
    BASE = Address("1230", "rue Saint-Denis", None, "Montréal", "QC", "H2X 1Y4")

    def test_correcting_the_number_keeps_everything_else(self):
        fixed = merge(self.BASE, Address(street_number="1320"))
        self.assertEqual(fixed, Address("1320", "rue Saint-Denis", None, "Montréal", "QC", "H2X 1Y4"))

    def test_another_city_drops_the_old_postal_code(self):
        moved = merge(self.BASE, Address(city="Laval"))
        self.assertEqual((moved.city, moved.province, moved.postal_code), ("Laval", "QC", None))


class HeardTests(unittest.TestCase):
    ADDRESS = Address("1230", "rue Saint-Denis", "4", "Montréal", "QC", "H2X 1Y4")

    def test_everything_the_caller_said_is_heard(self):
        said = [
            "Oui bonjour, c'est au douze trente rue Saint-Denis, appartement quatre",
            "à Montréal",
            "H deux X, un Y quatre",
        ]
        self.assertEqual(unheard_parts(self.ADDRESS, said), [])

    def test_an_assumed_city_and_postal_code_are_caught(self):
        said = ["c'est au 1230 Saint-Denis, appartement 4"]
        self.assertEqual(unheard_parts(self.ADDRESS, said), ["city", "postal_code"])

    def test_speech_to_text_spelling_slips_are_tolerated(self):
        self.assertTrue(heard("street_name", "boulevard René-Lévesque", ["sur le boulevard rene leveque"]))
        self.assertFalse(heard("city", "Laval", ["à Longueuil"]))

    def test_no_transcript_judges_nothing(self):
        self.assertEqual(unheard_parts(self.ADDRESS, []), [])

    def test_a_read_back_needs_the_number_and_the_street(self):
        self.assertTrue(readback_heard(self.ADDRESS, ["Donc 1230, rue Saint-Denis, à Montréal?"]))
        self.assertTrue(readback_heard(self.ADDRESS, ["So that's twelve thirty Saint-Denis?"]))
        self.assertFalse(readback_heard(self.ADDRESS, ["Et c'est à Montréal?"]))
        self.assertFalse(readback_heard(self.ADDRESS, ["Donc 1320, rue Saint-Denis?"]))


class AnswerTests(unittest.TestCase):
    def test_yes_and_no_in_both_languages(self):
        for yes in ("Oui", "Oui c'est ça", "Exactement", "Yes that's right", "Yep", "c'est en plein ça"):
            with self.subTest(yes=yes):
                self.assertTrue(caller_agreed(yes))
                self.assertFalse(caller_denied(yes))
        for no in ("Non", "Non, c'est 1320", "Pas tout à fait", "No, it's Laval", "Oui, non attendez"):
            with self.subTest(no=no):
                self.assertTrue(caller_denied(no))
                self.assertFalse(caller_agreed(no))

    def test_a_yes_with_punctuation_is_a_yes(self):
        for yes in ("Oui!", "Yes!", "Exact!", "C'est en plein ça!"):
            with self.subTest(yes=yes):
                self.assertTrue(caller_agreed(yes))

    def test_a_negated_yes_word_is_not_a_yes(self):
        for text in ("Ça va pas", "Not really", "Non, ça me va pas"):
            with self.subTest(text=text):
                self.assertFalse(caller_agreed(text))
        self.assertTrue(caller_agreed("Oui, pas de problème"))

    def test_what_blocks_a_confirmation(self):
        for text in ("Oui, mais c'est l'appartement 5", "Pardon?", "Comment?", "Non", "Is that 1 p.m.?"):
            with self.subTest(text=text):
                self.assertTrue(caller_objected(text))
        for text in ("Mm-hm.", "Oui", "Yes, that works", "Ouin", "C'est beau"):
            with self.subTest(text=text):
                self.assertFalse(caller_objected(text))
        self.assertTrue(caller_amended("Yes, but it's unit 5"))


class HalfWrittenNumberTests(unittest.TestCase):
    """The realtime voice wrote "douze trente" as "12 trente" (spoken test call,
    2026-12-01) and the civic number was refused, so the caller was asked again."""

    def test_digits_and_number_words_together_make_one_civic_number(self):
        cases = {
            "12 trente": "1230",
            "12 trente-cinq": "1235",
            "12 trente A": "1230A",
            "fifty-five 20": "5520",
            "55 twenty two": "5522",
        }
        for said, number in cases.items():
            with self.subTest(said=said):
                self.assertEqual(normalize_street_number(said), (number, None))
                # numbers_in lists numbers only, never a letter suffix.
                self.assertIn(number.rstrip("A"), numbers_in(f"Je suis au {said}, rue Saint-Denis"))

    def test_an_ambiguous_mix_is_not_guessed(self):
        self.assertEqual(normalize_street_number("4 cent 50"), (None, None))


class EnglishSpokenStreetTests(unittest.TestCase):
    def test_an_english_type_on_a_quebec_street_gives_the_official_name(self):
        cases = {
            "Saint-Laurent Boulevard": "boulevard Saint-Laurent",
            "Saint-Laurent Blvd": "boulevard Saint-Laurent",
            "Sherbrooke Street West": "rue Sherbrooke Ouest",
            "St Denis street": "rue Saint-Denis",
            "Sherbrooke St E": "rue Sherbrooke Est",
        }
        for said, official in cases.items():
            with self.subTest(said=said):
                self.assertEqual(canonical_street(said), official)

    def test_other_english_streets_keep_their_english_form(self):
        self.assertEqual(canonical_street("Main St"), "Main Street")
        self.assertEqual(canonical_street("Elm Avenue"), "Elm Avenue")


class FullReadBackTests(unittest.TestCase):
    def setUp(self):
        self.address = parse_parts(
            street_number="2100", street_name="rue Sainte-Catherine Est", unit="5", city="Montréal"
        ).address

    def test_every_part_must_be_read_back(self):
        self.assertTrue(readback_complete(self.address, "2100, rue Sainte-Catherine Est, appartement 5, à Montréal?"))
        self.assertFalse(readback_complete(self.address, "2100 rue Sainte-Catherine Est à Montréal?"))

    def test_the_unit_is_not_found_inside_the_civic_number(self):
        address = parse_parts(street_number="1250", street_name="rue Saint-Denis", unit="2", city="Montréal").address
        self.assertFalse(readback_complete(address, "1250 rue Saint-Denis à Montréal?"))


if __name__ == "__main__":
    unittest.main()
