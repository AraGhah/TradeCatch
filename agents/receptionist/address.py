"""Service addresses heard on the phone (pure, no LiveKit imports).

A voice model hears an address and writes down what it thinks it heard. This module
decides what is actually kept:

* the address is held as separate parts (civic number, street, unit, city, province,
  postal code), so a caller who corrects one part never has to repeat the others, and
  the receptionist can ask for exactly the part that is missing or unclear;
* spoken forms are normalised: "douze cent trente" / "twelve thirty" -> 1230,
  "H deux X un Y quatre" -> H2X 1Y4, "St-Denis" -> Saint-Denis, "boul." -> boulevard,
  and well-known Québec street and city names get their official spelling back
  ("rene levesque" -> René-Lévesque, "cote des neiges" -> Côte-des-Neiges);
* nothing is invented: each part is checked against what the caller really said
  (the call transcript). A part the caller never said, typically a city the model
  assumed, is flagged so the receptionist asks for it instead of booking with it;
* an address is only "confirmed" once the receptionist has read it back aloud and
  the caller did not say no (`readback_heard`, `caller_denied`).

The one-line `formatted` form matches the server's checkServiceAddress output
(src/product/scheduling/address.ts), which re-checks it before a booking.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field, replace
from itertools import zip_longest
from typing import Iterable, Mapping

PARTS = ("street_number", "street_name", "unit", "city", "province", "postal_code")

# What the receptionist asks for, per part, in the words the model reads.
PART_LABELS: Mapping[str, str] = {
    "street_number": "the civic (street) number",
    "street_name": "the street name",
    "unit": "the apartment or unit number",
    "city": "the city",
    "province": "the province (or the postal code)",
    "postal_code": "the postal code",
}

MAX_STREET = 120
MAX_CITY = 80
MAX_UNIT = 20

# -- text helpers ---------------------------------------------------------


def fold(text: str) -> str:
    """Lower case, accents removed, apostrophes and dashes as spaces."""
    decomposed = unicodedata.normalize("NFKD", text.lower())
    plain = "".join(c for c in decomposed if not unicodedata.combining(c))
    plain = re.sub(r"[’'`´\-–—_/.,;:()#!?¿¡«»\"“”]", " ", plain)
    return " ".join(plain.split())


def _words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", fold(text))


# -- spoken numbers -------------------------------------------------------

_UNITS = {
    # French
    "zero": 0, "un": 1, "une": 1, "deux": 2, "trois": 3, "quatre": 4, "cinq": 5,
    "six": 6, "sept": 7, "huit": 8, "neuf": 9,
    # English
    "oh": 0, "o": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "seven": 7, "eight": 8, "nine": 9,
}
_TEENS = {
    "dix": 10, "onze": 11, "douze": 12, "treize": 13, "quatorze": 14, "quinze": 15, "seize": 16,
    "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14, "fifteen": 15,
    "sixteen": 16, "seventeen": 17, "eighteen": 18, "nineteen": 19,
}
_TENS = {
    "vingt": 20, "vingts": 20, "trente": 30, "quarante": 40, "cinquante": 50, "soixante": 60,
    "septante": 70, "huitante": 80, "octante": 80, "nonante": 90,
    "twenty": 20, "thirty": 30, "forty": 40, "fourty": 40, "fifty": 50, "sixty": 60,
    "seventy": 70, "eighty": 80, "ninety": 90,
}
_HUNDRED = {"cent", "cents", "hundred"}
_THOUSAND = {"mille", "mil", "thousand"}
_JOINERS = {"et", "and"}
_NUMBER_WORDS = set(_UNITS) | set(_TEENS) | set(_TENS) | _HUNDRED | _THOUSAND


class _Chunk:
    """One spoken number being built ("quatre vingt douze" -> 92)."""

    def __init__(self) -> None:
        self.total = 0  # thousands already folded in
        self.current = 0  # below a thousand
        self.last: str | None = None  # "unit" | "teen" | "tens" | "hundred" | "thousand"
        self.words = 0

    def value(self) -> int:
        return self.total + self.current

    def take(self, word: str) -> bool:
        """Add `word` to this number; False when it starts a new number instead."""
        last = self.last
        if word in _UNITS:
            n = _UNITS[word]
            if last in (None, "hundred", "thousand") or (last == "tens" and self.current % 10 == 0):
                if last == "tens" and n == 0:
                    return False
                self.current += n
                self.last = "unit"
            else:
                return False
        elif word in _TEENS:
            n = _TEENS[word]
            # "soixante-douze" = 72, "quatre-vingt-dix" = 90; elsewhere a teen starts a number.
            if last in (None, "hundred", "thousand") or (
                last == "tens" and self.current % 100 in (60, 80)
            ):
                self.current += n
                self.last = "teen"
            else:
                return False
        elif word in _TENS:
            n = _TENS[word]
            if n == 20 and last == "unit" and self.current % 100 == 4:
                self.current += 80 - 4  # "quatre-vingt" = 80
                self.last = "tens"
            elif last in (None, "hundred", "thousand"):
                self.current += n
                self.last = "tens"
            else:
                return False
        elif word in _HUNDRED:
            below = self.current % 100
            if last in ("hundred", "thousand") or below >= 100:
                return False
            self.current = (self.current - below) + max(below, 1) * 100
            self.last = "hundred"
        elif word in _THOUSAND:
            if last == "thousand":
                return False
            self.total += max(self.current, 1) * 1000
            self.current = 0
            self.last = "thousand"
        else:
            return False
        self.words += 1
        return True


def _spoken_number(words: list[str]) -> str | None:
    """Digits for a run of number words, or None.

    Several numbers in a row are read the way addresses are said: "douze trente" and
    "twelve thirty" are 1230, "one two three zero" is 1230, "twelve oh five" is 1205.
    """
    words = [w for w in words if w not in _JOINERS]
    if not words or any(w not in _NUMBER_WORDS for w in words):
        return None
    chunks: list[_Chunk] = []
    for word in words:
        if not chunks or not chunks[-1].take(word):
            chunk = _Chunk()
            if not chunk.take(word):
                return None
            chunks.append(chunk)
    if len(chunks) == 1:
        return str(chunks[0].value())
    out = str(chunks[0].value())
    for chunk in chunks[1:]:
        value = chunk.value()
        # "twelve oh five": the "oh" already stands for the leading zero.
        out += str(value)
    return out


def _mixed_number(words: list[str]) -> str | None:
    """Digits for a number written half in digits, half in words, the way a recogniser
    often writes a civic number said in pieces: "12 trente" (douze trente) is 1230,
    "fifty-five 20" is 5520 (seen on a spoken test call, 2026-12-01: the realtime voice
    wrote "12 trente" and the number was refused). A digit group followed by "cent" or
    "mille" is ambiguous ("4 cent 50"): None, so the caller is asked again."""
    if not any(w.isdigit() for w in words) or all(w.isdigit() for w in words):
        return None
    out = ""
    run: list[str] = []
    for word in words + [""]:
        if word in _NUMBER_WORDS or (run and word in _JOINERS):
            if not run and out and (word in _HUNDRED or word in _THOUSAND):
                return None
            run.append(word)
            continue
        if run:
            spoken = _spoken_number(run)
            if spoken is None:
                return None
            out += spoken
            run = []
        if word.isdigit():
            out += word
        elif word:
            return None
    return out if 0 < len(out) <= 6 else None


def numbers_in(text: str | None) -> set[str]:
    """Every number said in a sentence, as digits: "1230", "douze trente", "4-1230"."""
    found: set[str] = set()
    if not text:
        return found
    for run in re.findall(r"\d+", fold(text)):
        found.add(str(int(run)) if run.strip("0") else "0")
    # "12 30" or "1 2 3 0": a number said in pieces, written as heard.
    for grouped in re.findall(r"\b\d{1,3}(?:[ .]\d{1,3})+\b", fold(text)):
        joined = re.sub(r"\D", "", grouped)
        if len(joined) <= 6:
            found.add(joined)
    run: list[str] = []
    for word in _words(text) + ["."]:
        if word in _NUMBER_WORDS or (run and word in _JOINERS):
            run.append(word)
            continue
        if run:
            spoken = _spoken_number(run)
            if spoken:
                found.add(spoken)
            # Digit by digit, every single word: "un deux trois" is also 123.
            if all(w in _UNITS for w in run if w not in _JOINERS) and len(run) > 1:
                found.add("".join(str(_UNITS[w]) for w in run if w not in _JOINERS))
            run = []
    # Half digits, half words: "12 trente" is 1230.
    mixed: list[str] = []
    for word in _words(text) + ["."]:
        if word.isdigit() or word in _NUMBER_WORDS or (mixed and word in _JOINERS):
            mixed.append(word)
            continue
        spoken = _mixed_number(mixed) if mixed else None
        if spoken:
            found.add(spoken)
        mixed = []
    return found


def normalize_street_number(raw: str | None) -> tuple[str | None, str | None]:
    """(civic number, unit) from what was heard: "1230", "1230 A", "douze trente",
    "4-1230" (Québec writes the unit first). (None, None) if it is not a number."""
    if not raw or not raw.strip():
        return None, None
    text = raw.strip()
    dashed = re.fullmatch(r"\s*(\d{1,5}[A-Za-z]?)\s*[-–]\s*(\d{1,6})\s*", text)
    if dashed:
        return dashed.group(2), dashed.group(1).upper()
    plain = re.fullmatch(r"\s*(\d{1,6})\s*([A-Za-z])?\s*", text)
    if plain:
        return plain.group(1) + (plain.group(2) or "").upper(), None
    # Said in pieces and written as heard: "12 30" (douze trente), "1 2 3 0".
    pieces = re.fullmatch(r"\s*(\d{1,3}(?:[ .]\d{1,3})+)\s*([A-Za-z])?\s*", text)
    if pieces:
        joined = re.sub(r"\D", "", pieces.group(1))
        if len(joined) <= 6:
            return joined + (pieces.group(2) or "").upper(), None
    words = _words(text)
    suffix = None
    if len(words) > 1 and len(words[-1]) == 1 and words[-1].isalpha() and words[-1] not in _UNITS:
        suffix = words[-1].upper()
        words = words[:-1]
    spoken = _spoken_number(words) or _mixed_number(words)
    if spoken and len(spoken) <= 6:
        return spoken + (suffix or ""), None
    return None, None


# -- postal codes ---------------------------------------------------------

# How letters are said when a caller spells a postal code.
_LETTER_NAMES = {
    # French
    "be": "B", "ce": "C", "de": "D", "effe": "F", "ge": "G", "hache": "H", "ache": "H",
    "ji": "J", "ka": "K", "elle": "L", "emme": "M", "enne": "N", "pe": "P", "ku": "Q",
    "erre": "R", "esse": "S", "te": "T", "ve": "V", "ixe": "X", "zede": "Z", "zed": "Z",
    # English
    "bee": "B", "cee": "C", "see": "C", "dee": "D", "ef": "F", "gee": "G", "aitch": "H",
    "jay": "J", "kay": "K", "el": "L", "em": "M", "en": "N", "pee": "P", "cue": "Q",
    "ar": "R", "ess": "S", "tee": "T", "vee": "V", "ex": "X", "why": "Y", "zee": "Z",
}
_TWO_WORD_LETTERS = {("i", "grec"): "Y", ("double", "ve"): "W", ("double", "u"): "W"}

# Canadian postal codes never use D, F, I, O, Q or U, and W/Z never lead.
_POSTAL_RE = re.compile(r"^([ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z])(\d[ABCEGHJ-NPRSTV-Z]\d)$")

POSTAL_PROVINCES: Mapping[str, tuple[str, ...]] = {
    "A": ("NL",), "B": ("NS",), "C": ("PE",), "E": ("NB",), "G": ("QC",), "H": ("QC",),
    "J": ("QC",), "K": ("ON",), "L": ("ON",), "M": ("ON",), "N": ("ON",), "P": ("ON",),
    "R": ("MB",), "S": ("SK",), "T": ("AB",), "V": ("BC",), "X": ("NT", "NU"), "Y": ("YT",),
}


def postal_symbols(text: str | None) -> str:
    """Letters and digits of a spelled-out code: "H deux X, un Y quatre" -> "H2X1Y4"."""
    if not text:
        return ""
    words = _words(text)
    out: list[str] = []
    i = 0
    while i < len(words):
        word = words[i]
        pair = (word, words[i + 1]) if i + 1 < len(words) else None
        if pair in _TWO_WORD_LETTERS:
            out.append(_TWO_WORD_LETTERS[pair])  # type: ignore[index]
            i += 2
            continue
        if word.isdigit():
            out.append(word)
        elif len(word) <= 6 and re.search(r"\d", word) and re.search(r"[a-z]", word):
            out.append(word.upper())  # "h2x", "1y4", "h2x1y4"
        elif len(word) == 1 and word.isalpha():
            out.append(word.upper())
        elif word in _UNITS:
            out.append(str(_UNITS[word]))
        elif word in _LETTER_NAMES:
            out.append(_LETTER_NAMES[word])
        i += 1
    return "".join(out).upper()


def normalize_postal(raw: str | None) -> str | None:
    """"H2X 1Y4" for any way the code was written or spelled, else None."""
    compact = postal_symbols(raw)
    match = _POSTAL_RE.match(compact)
    return f"{match.group(1)} {match.group(2)}" if match else None


# -- provinces, cities, streets -------------------------------------------

_PROVINCES: Mapping[str, tuple[str, ...]] = {
    "QC": ("qc", "quebec", "pq", "province de quebec"),
    "ON": ("on", "ont", "ontario"),
    "NB": ("nb", "new brunswick", "nouveau brunswick"),
    "NS": ("ns", "nova scotia", "nouvelle ecosse"),
    "PE": ("pe", "pei", "ipe", "prince edward island", "ile du prince edouard"),
    "NL": ("nl", "nf", "newfoundland", "terre neuve"),
    "MB": ("mb", "manitoba"),
    "SK": ("sk", "saskatchewan"),
    "AB": ("ab", "alberta"),
    "BC": ("bc", "british columbia", "colombie britannique"),
    "YT": ("yt", "yukon"),
    "NT": ("nt", "northwest territories", "territoires du nord ouest"),
    "NU": ("nu", "nunavut"),
}


def province_code(raw: str | None) -> str | None:
    key = fold(raw or "")
    for code, names in _PROVINCES.items():
        if key in names:
            return code
    return None


# Québec municipalities and Montréal boroughs callers name most, with their official
# spelling. A city on this list is in Québec, so the province is not asked for.
QUEBEC_PLACES = (
    "Montréal", "Laval", "Longueuil", "Québec", "Gatineau", "Sherbrooke", "Saguenay", "Lévis",
    "Trois-Rivières", "Terrebonne", "Saint-Jean-sur-Richelieu", "Repentigny", "Brossard",
    "Drummondville", "Saint-Jérôme", "Granby", "Blainville", "Saint-Hyacinthe", "Mirabel",
    "Shawinigan", "Dollard-des-Ormeaux", "Rimouski", "Châteauguay", "Mascouche",
    "Victoriaville", "Rouyn-Noranda", "Salaberry-de-Valleyfield", "Boucherville",
    "Sorel-Tracy", "Vaudreuil-Dorion", "Saint-Eustache", "Côte-Saint-Luc", "Pointe-Claire",
    "Kirkland", "Beaconsfield", "Westmount", "Mont-Royal", "Boisbriand", "Sainte-Thérèse",
    "Candiac", "La Prairie", "Chambly", "Saint-Bruno-de-Montarville", "Sainte-Julie",
    "Varennes", "Saint-Constant", "Saint-Lambert", "Beloeil", "Mont-Saint-Hilaire",
    "L'Assomption", "Joliette", "Saint-Lazare", "Rosemère", "Lorraine", "Bois-des-Filion",
    "Deux-Montagnes", "Pincourt", "L'Île-Perrot", "Magog", "Alma", "Sept-Îles", "Val-d'Or",
    "Baie-Comeau", "Thetford Mines", "Cowansville", "Lachute", "Sainte-Marie",
    "Saint-Georges", "Matane", "Amos", "Dorval", "Sainte-Catherine", "Delson",
    "Saint-Basile-le-Grand", "Carignan", "Saint-Amable", "Sainte-Anne-des-Plaines",
    "Saint-Colomban", "Prévost", "Sainte-Sophie", "Saint-Lin–Laurentides", "Sainte-Adèle",
    "Saint-Sauveur", "Mont-Tremblant", "Saint-Charles-Borromée", "Lavaltrie", "Contrecoeur",
    "Saint-Rémi", "Beauharnois", "Les Cèdres", "Hudson", "Rigaud", "Bromont", "Coaticook",
    "Saint-Augustin-de-Desmaures", "L'Ancienne-Lorette", "Stoneham", "Boischatel",
    "Chicoutimi", "Jonquière", "La Baie", "Lachine", "LaSalle", "Verdun", "Outremont",
    "Saint-Laurent", "Saint-Léonard", "Anjou", "Montréal-Nord", "Montréal-Est",
    "Montréal-Ouest", "Pierrefonds", "Roxboro", "Rivière-des-Prairies", "Pointe-aux-Trembles",
    "Rosemont", "Villeray", "Ahuntsic", "Hochelaga", "Mercier", "Plateau-Mont-Royal",
    "Le Plateau", "Griffintown", "Saint-Henri", "Pointe-Saint-Charles", "Notre-Dame-de-Grâce",
    "Côte-des-Neiges", "Hampstead", "Sainte-Geneviève", "Île-Bizard", "Charlesbourg",
    "Beauport", "Sainte-Foy", "Sillery", "Cap-Rouge", "Val-Bélair", "Loretteville", "Hull",
    "Aylmer", "Gatineau", "Buckingham", "Fleurimont", "Lennoxville", "Rock Forest",
    "Greenfield Park", "Saint-Hubert", "Vieux-Longueuil", "Chomedey", "Sainte-Rose",
    "Auteuil", "Vimont", "Fabreville", "Duvernay", "Pont-Viau", "Laval-des-Rapides",
    "Sainte-Dorothée", "Saint-François", "Saint-Vincent-de-Paul", "Lachenaie",
    "La Plaine", "Le Gardeur", "Charlemagne", "Saint-Zotique", "Coteau-du-Lac",
    "Notre-Île-Perrot", "Senneville", "Baie-D'Urfé", "Sainte-Anne-de-Bellevue",
)

# Streets callers name most in Montréal, Laval, the South Shore and Québec City, with
# their official spelling (accents and hyphens). Speech-to-text writes them in many
# ways ("rene levesque", "St Denis", "cote des neiges"); this gives the form a
# technician's GPS finds. Any other street keeps the caller's words, tidied.
QUEBEC_STREETS = (
    "René-Lévesque", "Côte-des-Neiges", "Côte-Sainte-Catherine", "Côte-Vertu",
    "Côte-de-Liesse", "Côte-Saint-Antoine", "Côte-Saint-Luc", "Mont-Royal", "Saint-Laurent",
    "Saint-Denis", "Sainte-Catherine", "Saint-Hubert", "Saint-Joseph", "Saint-Urbain",
    "Saint-Zotique", "Saint-Michel", "Saint-Jacques", "Saint-Antoine", "Saint-Paul",
    "Saint-Charles", "Saint-Martin", "Saint-Jean", "Saint-Jean-Baptiste", "Saint-Viateur",
    "Sainte-Rose", "Sainte-Marie", "Jean-Talon", "Henri-Bourassa", "Notre-Dame",
    "Pie-IX", "Christophe-Colomb", "De Lorimier", "Papineau", "Sherbrooke", "Ontario",
    "Hochelaga", "Rosemont", "Masson", "Beaubien", "Bélanger", "Jarry", "Laurier",
    "Fleury", "Gouin", "Lacordaire", "Langelier", "Viau", "Décarie", "Cavendish",
    "Monkland", "Queen-Mary", "Van Horne", "Bernard", "Fairmount", "Duluth", "Rachel",
    "Marie-Anne", "Peel", "Guy", "Atwater", "Crescent", "Bishop", "Mackay",
    "Wellington", "Monk", "Newman", "Champlain", "LaSalle", "Lapierre", "Bourassa",
    "Taschereau", "Roland-Therrien", "Cousineau", "Grande Allée", "Chomedey",
    "Curé-Labelle", "Le Carrefour", "Saint-Elzéar", "Concorde",
    "Lévesque", "Pie-X", "Jacques-Bédard", "Wilfrid-Hamel", "Charest", "Cartier",
    "Maguire", "Lebourgneuf", "Henri-IV", "Robert-Bourassa",
    "Marcel-Laurin", "Pierre-Bernard", "Lionel-Groulx", "Georges-Vanier", "Maisonneuve",
    "De Maisonneuve", "Park", "Saint-Patrick", "Bridge", "Notre-Dame-de-Grâce",
    "Sauvé", "Légendre", "Crémazie", "Métropolitaine", "Industriel", "Saint-Vallier",
    "De Bleury", "Berri", "Amherst", "Plessis", "Iberville", "Frontenac", "Darling",
    "Lafontaine", "Dickson", "Honoré-Beaugrand", "Sherbrooke Est", "Sherbrooke Ouest",
)

# Street types, as the official French or English form, keyed by what is said or written.
_FR_TYPES = {
    "rue": "rue", "r": "rue", "avenue": "avenue", "av": "avenue", "ave": "avenue",
    "boulevard": "boulevard", "boul": "boulevard", "bd": "boulevard", "blvd": "boulevard",
    "chemin": "chemin", "ch": "chemin", "route": "route", "rte": "route",
    "montee": "montée", "mtee": "montée", "rang": "rang", "place": "place", "pl": "place",
    "croissant": "croissant", "cr": "croissant", "terrasse": "terrasse", "impasse": "impasse",
    "allee": "allée", "cote": "côte", "carre": "carré", "promenade": "promenade",
    "ruelle": "ruelle", "square": "square", "voie": "voie", "autoroute": "autoroute",
    "rond": "rond-point", "cours": "cours", "parc": "parc", "passage": "passage",
}
_EN_TYPES = {
    "street": "Street", "st": "Street", "road": "Road", "rd": "Road", "drive": "Drive",
    "dr": "Drive", "lane": "Lane", "ln": "Lane", "court": "Court", "ct": "Court",
    "crescent": "Crescent", "cres": "Crescent", "way": "Way", "circle": "Circle",
    "terrace": "Terrace", "trail": "Trail", "highway": "Highway", "hwy": "Highway",
    "parkway": "Parkway", "pkwy": "Parkway", "avenue": "Avenue", "ave": "Avenue",
    "boulevard": "Boulevard", "blvd": "Boulevard", "place": "Place", "pl": "Place",
}
_DIRECTIONS = {
    "est": "Est", "ouest": "Ouest", "nord": "Nord", "sud": "Sud", "e": "Est", "o": "Ouest",
    "east": "East", "west": "West", "north": "North", "south": "South",
    "w": "West", "n": "North", "s": "South",
}
_EN_TO_FR_TYPES = {
    "Street": "rue", "Avenue": "avenue", "Boulevard": "boulevard", "Road": "chemin", "Place": "place",
}
_EN_TO_FR_DIRECTIONS = {"East": "Est", "West": "Ouest", "North": "Nord", "South": "Sud"}
# Words that stay lower case inside a French street or city name.
_PARTICLES = {"de", "du", "des", "la", "le", "les", "d", "l", "sur", "en", "aux", "au", "et"}
_UNIT_WORDS = (
    "appartement", "apartment", "app", "appt", "apt", "unite", "unit", "suite", "bureau",
    "bur", "local", "logement", "log", "porte", "door",
)


def _key(text: str) -> str:
    return fold(text).replace(" ", "")


_STREET_INDEX = {_key(name): name for name in QUEBEC_STREETS}
_PLACE_INDEX = {_key(name): name for name in QUEBEC_PLACES}


def _expand_saints(words: list[str]) -> list[str]:
    """"st"/"ste" before a name is a saint: "St Denis" -> "Saint Denis"."""
    out: list[str] = []
    for i, word in enumerate(words):
        low = fold(word)
        followed = i + 1 < len(words)
        if low in ("st", "saint") and followed:
            out.append("Saint")
        elif low in ("ste", "sainte") and followed:
            out.append("Sainte")
        else:
            out.append(word)
    return out


def _title(word: str, first: bool) -> str:
    low = word.lower()
    if not first and fold(low) in _PARTICLES:
        return low
    if re.fullmatch(r"[ivx]+", low) and len(low) <= 4:
        return low.upper()  # Pie-IX, Henri-IV
    if low.startswith(("mc", "mac")) and len(low) > 3:
        cut = 2 if low.startswith("mc") else 3
        return low[:cut].capitalize() + low[cut:].capitalize()
    return low[:1].upper() + low[1:]


def _tidy_name(text: str) -> str:
    """Capitalise a name the way it is written, joining saints with a hyphen."""
    words = re.split(r"\s+", text.strip())
    words = _expand_saints([w for w in words if w])
    pieces: list[str] = []
    for i, word in enumerate(words):
        parts = re.split(r"([\-–'’])", word)
        built = "".join(
            p if p in "-–'’" else _title(p, first=(i == 0 and j == 0))
            for j, p in enumerate(parts)
            if p
        )
        pieces.append(built)
    joined = " ".join(pieces)
    # Saint-X: Québec odonyms and towns always hyphenate the saint.
    joined = re.sub(r"\b(Saint|Sainte) (?=[A-ZÀ-Ý])", r"\1-", joined)
    return joined


def canonical_city(raw: str | None) -> str | None:
    """The official spelling of a city ("ste therese" -> "Sainte-Thérèse"), or tidied text."""
    if not raw or not raw.strip():
        return None
    text = raw.strip()[:MAX_CITY]
    expanded = " ".join(_expand_saints(text.split()))
    known = _PLACE_INDEX.get(_key(expanded))
    return known or _tidy_name(text)


def is_quebec_place(city: str | None) -> bool:
    return bool(city) and _key(" ".join(_expand_saints(city.split()))) in _PLACE_INDEX  # type: ignore[union-attr]


# "St-Denis", "Ste Catherine": a saint, but not "Sherbrooke St E" (Street East).
_SAINT_ABBREV = re.compile(
    r"\b(Ste|St)\b\.?[\s\-]+(?=[A-Za-zÀ-ÿ]{2,})"
    r"(?!(?:est|ouest|east|west|nord|north|sud|south|apt|app|unit|suite)\b)",
    re.IGNORECASE,
)
_LEADING_PARTICLES = (("de", "la"), ("de", "l"), ("du",), ("des",), ("de",), ("d",), ("la",), ("le",))


def _lookup_street(words: list[str]) -> str:
    """The official form of a known street, keeping a leading "du"/"de la" in lower case
    ("du Mont-Royal", "de la Gauchetière"); any other street is tidied as said."""
    expanded = _expand_saints(words)
    whole = _STREET_INDEX.get(_key(" ".join(expanded)))
    if whole:
        return whole
    folded = [fold(w) for w in expanded]
    for particle in _LEADING_PARTICLES:
        n = len(particle)
        if len(folded) > n and tuple(folded[:n]) == particle:
            rest = expanded[n:]
            known = _STREET_INDEX.get(_key(" ".join(rest)))
            lead = " ".join(particle) if particle[-1] not in ("l", "d") else " ".join(particle) + "'"
            lead = lead.replace(" '", "'")
            body = known or _tidy_name(" ".join(rest))
            return f"{lead}{'' if lead.endswith(chr(39)) else ' '}{body}"
    return _tidy_name(" ".join(words))


def canonical_street(raw: str | None) -> str | None:
    """"rue St-Denis" -> "rue Saint-Denis", "boul rene levesque o" -> "boulevard
    René-Lévesque Ouest", "main st" -> "Main Street". None when empty."""
    if not raw or not raw.strip():
        return None
    text = re.sub(r"\s+", " ", raw.strip())[:MAX_STREET]
    text = _SAINT_ABBREV.sub(lambda m: "Sainte-" if m.group(1).lower() == "ste" else "Saint-", text)
    text = re.sub(r"\b([dlDL])['’]\s*", r"\1' ", text)  # "l'Église" -> "l' Église"
    words = [w for w in re.split(r"[\s,]+", text) if w]
    if not words:
        return None
    folded = [fold(w) for w in words]

    french_type = None
    if folded[0] in _FR_TYPES and len(words) > 1:
        french_type = _FR_TYPES[folded[0]]
        words, folded = words[1:], folded[1:]
    english_type = None
    direction = None
    if not french_type and len(words) > 2 and folded[-1] in _DIRECTIONS and folded[-2] in _EN_TYPES:
        # "Sherbrooke Street West": the direction comes after the English type.
        direction = _DIRECTIONS[folded[-1]]
        words, folded = words[:-1], folded[:-1]
    if not french_type and len(words) > 1 and folded[-1] in _EN_TYPES:
        english_type = _EN_TYPES[folded[-1]]
        words, folded = words[:-1], folded[:-1]
    if direction is None and len(words) > 1 and folded[-1] in _DIRECTIONS:
        direction = _DIRECTIONS[folded[-1]]
        words = words[:-1]
    name = _lookup_street(words)
    if english_type in _EN_TO_FR_TYPES and _key(name) in _STREET_INDEX:
        # An English speaker's "Saint-Laurent Boulevard" is the Québec street officially
        # named "boulevard Saint-Laurent": book it under that name.
        french_type, english_type = _EN_TO_FR_TYPES[english_type], None
    if french_type and direction in _EN_TO_FR_DIRECTIONS:
        # "boulevard René-Lévesque O", "Sherbrooke Street West": French street, French direction.
        direction = _EN_TO_FR_DIRECTIONS[direction]
    if french_type:
        out = f"{french_type} {name}"
    elif english_type:
        out = f"{name} {english_type}"
    else:
        out = name
    if direction:
        out = f"{out} {direction}"
    return re.sub(r"\b([dlDL]') ", r"\1", out)


_UNIT_RE = re.compile(
    r"(?:\b(?:appartement|apartment|app|appt|apt|unit[eé]?|suite|bureau|bur|local|logement"
    r"|log|porte|door)\b\.?\s*(?:no\.?|num[eé]ro|number)?\s*#?\s*|#\s*)"
    r"([0-9]{1,5}[A-Za-z]?|[A-Za-z])\b",
    re.IGNORECASE,
)


def _unit_from(text: str) -> tuple[str, str | None]:
    """Take "app. 4" / "apt 4B" / "#4" / "unité 200" out of a street or address."""
    match = _UNIT_RE.search(text)
    if not match:
        return text, None
    rest = text[: match.start()] + text[match.end():]
    rest = re.sub(r"\s*,\s*,", ",", rest)
    rest = re.sub(r"\s+", " ", rest).strip(" ,")
    return rest, match.group(1).upper()


def normalize_unit(raw: str | None) -> str | None:
    """"app. 4", "4B", "quatre", "#12" -> "4", "4B", "4", "12"."""
    if not raw or not raw.strip():
        return None
    text = raw.strip()
    _, unit = _unit_from(text)
    if unit:
        return unit[:MAX_UNIT]
    if re.fullmatch(r"[0-9]{1,5}[A-Za-z]?|[A-Za-z]", text):
        return text.upper()
    spoken = _spoken_number([w for w in _words(text) if w not in _UNIT_WORDS])
    return spoken[:MAX_UNIT] if spoken else text.upper()[:MAX_UNIT]


# -- one address ----------------------------------------------------------


@dataclass(frozen=True)
class Address:
    street_number: str | None = None
    street_name: str | None = None
    unit: str | None = None
    city: str | None = None
    province: str | None = None
    postal_code: str | None = None

    def get(self, part: str) -> str | None:
        return getattr(self, part)

    def missing(self) -> list[str]:
        """Parts a crew needs to find the place, in the order to ask for them."""
        out = [p for p in ("street_number", "street_name", "city") if not self.get(p)]
        if not self.province:
            out.append("province")
        return out

    @property
    def complete(self) -> bool:
        return not self.missing()

    @property
    def empty(self) -> bool:
        return not any(self.get(p) for p in PARTS)

    def street(self) -> str:
        return " ".join(x for x in (self.street_number, self.street_name) if x)

    def formatted(self) -> str:
        """One line, the same shape the server's address check produces."""
        tail = " ".join(x for x in (self.province, self.postal_code) if x)
        return ", ".join(
            x
            for x in (
                self.street(),
                f"#{self.unit}" if self.unit else None,
                self.city,
                tail or None,
            )
            if x
        )

    def readback_of(self, parts: tuple[str, ...], language: str) -> str:
        """Only the named parts, for confirming a correction."""
        if "street_number" in parts or "street_name" in parts:
            only = Address(street_number=self.street_number, street_name=self.street_name)
        else:
            only = Address()
        values = {p: only.get(p) or (self.get(p) if p in parts else None) for p in PARTS}
        return Address(**values).readback(language)

    def readback(self, language: str) -> str:
        """The address as it should be read back to the caller, in their language."""
        french = language != "en"
        parts = []
        if self.street_number or self.street_name:
            parts.append(
                f"{self.street_number}, {self.street_name}"
                if self.street_number and self.street_name
                else self.street()
            )
        if self.unit:
            parts.append(f"{'appartement' if french else 'unit'} {self.unit}")
        if self.city:
            parts.append(f"{'à ' if french else 'in '}{self.city}")
        if self.postal_code:
            spaced = " ".join(self.postal_code.replace(" ", ""))
            parts.append(f"{'code postal' if french else 'postal code'} {spaced}")
        return ", ".join(parts)


def merge(base: Address, update: Address) -> Address:
    """A correction replaces only the parts the caller gave again."""
    # A part not given again is kept ("non, c'est rue Saint-Hubert" keeps the number);
    # the whole address is read back again before it counts as confirmed.
    values = {p: update.get(p) or base.get(p) for p in PARTS}
    if update.city and update.city != base.city and not update.province:
        # Moving to another city: the old province only stands if it still fits.
        values["province"] = "QC" if is_quebec_place(update.city) else base.province
    if update.postal_code is None and update.city and update.city != base.city:
        values["postal_code"] = None  # the old code belongs to the old city
    return Address(**values)


@dataclass
class ParsedParts:
    address: Address
    problems: dict[str, str] = field(default_factory=dict)


def parse_parts(
    *,
    street_number: str | None = None,
    street_name: str | None = None,
    unit: str | None = None,
    city: str | None = None,
    province: str | None = None,
    postal_code: str | None = None,
    full: str | None = None,
) -> ParsedParts:
    """Separate parts as the model heard them (they win), else one free-text line."""
    problems: dict[str, str] = {}
    free = parse_free_text(full) if full and full.strip() else Address()

    number, number_unit = normalize_street_number(street_number)
    if street_number and street_number.strip() and number is None:
        problems["street_number"] = "not a civic number"

    street_raw = (street_name or "").strip()
    if street_raw:
        street_raw, street_unit = _unit_from(street_raw)
        lead = re.match(r"^\s*(\d{1,6}[A-Za-z]?)\b[\s,]*(.*)$", street_raw)
        if lead and lead.group(2):
            # "1230 rue Saint-Denis" passed as the street name.
            number = number or lead.group(1).upper()
            street_raw = lead.group(2)
        number_unit = number_unit or street_unit
    street = canonical_street(street_raw) if street_raw else None

    unit_value = normalize_unit(unit) or number_unit
    city_value = canonical_city(city)

    province_value = None
    if province and province.strip():
        province_value = province_code(province)
        if province_value is None:
            problems["province"] = "not a Canadian province"

    postal_value = None
    if postal_code and postal_code.strip():
        postal_value = normalize_postal(postal_code)
        if postal_value is None:
            problems["postal_code"] = "not a valid Canadian postal code (letter digit letter, digit letter digit)"

    address = Address(
        street_number=number or free.street_number,
        street_name=street or free.street_name,
        unit=unit_value or free.unit,
        city=city_value or free.city,
        province=province_value or free.province,
        postal_code=postal_value or free.postal_code,
    )
    return ParsedParts(fill_province(address), problems)


def fill_province(address: Address) -> Address:
    """The province, when the postal code or a known Québec city settles it."""
    if address.postal_code:
        allowed = POSTAL_PROVINCES.get(address.postal_code[0], ())
        if not address.province and len(allowed) == 1:
            return replace(address, province=allowed[0])
    if not address.province and is_quebec_place(address.city):
        return replace(address, province="QC")
    return address


def province_conflict(address: Address) -> bool:
    if not (address.postal_code and address.province):
        return False
    return address.province not in POSTAL_PROVINCES.get(address.postal_code[0], ())


def parse_free_text(text: str) -> Address:
    """"1230 rue Saint-Denis, app. 4, Montréal, QC H2X 1Y4" (any order of the tail)."""
    rest = re.sub(r"\s+", " ", text.strip())
    postal = None
    match = re.search(
        r"\b([A-Za-z]\d[A-Za-z])[\s-]?(\d[A-Za-z]\d)\b", rest
    )
    if match:
        postal = normalize_postal(match.group(0))
        if postal:
            rest = (rest[: match.start()] + rest[match.end():]).strip(" ,")
    rest, unit = _unit_from(rest)
    segments = [s.strip() for s in rest.split(",") if s.strip()]
    province = None
    if segments:
        tail = fold(segments[-1])
        for code, names in _PROVINCES.items():
            for name in sorted(names, key=len, reverse=True):
                if tail == name:
                    province = code
                    segments = segments[:-1]
                    break
                if tail.endswith(" " + name) and len(name) > 2:
                    province = code
                    segments[-1] = segments[-1][: -len(name)].strip(" ,")
                    break
            if province:
                break
    number = street = city = None
    if segments:
        first = segments[0]
        lead = re.match(r"^\s*(\d{1,5}[A-Za-z]?\s*-\s*)?(\d{1,6}[A-Za-z]?)\b[\s,]*(.*)$", first)
        if lead:
            if lead.group(1) and not unit:
                unit = lead.group(1).strip(" -").upper()
            number = lead.group(2).upper()
            first = lead.group(3)
        if len(segments) == 1 and first:
            # No commas: a known city at the end is the city.
            words = first.split()
            for cut in range(min(4, len(words) - 1), 0, -1):
                candidate = " ".join(words[-cut:])
                if is_quebec_place(candidate):
                    city = canonical_city(candidate)
                    first = " ".join(words[:-cut])
                    break
        street = canonical_street(first) if first else None
        if len(segments) > 1:
            city = canonical_city(segments[1])
    return fill_province(
        Address(number, street, unit, city, province, postal)
    )


# -- was it really said? --------------------------------------------------

_STREET_NOISE = (
    set(_FR_TYPES) | set(_EN_TYPES) | set(_DIRECTIONS) | _PARTICLES | {"saint", "sainte", "st", "ste"}
)


def _close(a: str, b: str) -> bool:
    """Same word, allowing one slip in a long one (speech-to-text spelling)."""
    if a == b:
        return True
    if min(len(a), len(b)) < 5 or abs(len(a) - len(b)) > 1:
        return False
    # One insertion, deletion or substitution.
    if len(a) == len(b):
        return sum(x != y for x, y in zip(a, b)) <= 1
    short, long_ = (a, b) if len(a) < len(b) else (b, a)
    for i in range(len(long_)):
        if long_[:i] + long_[i + 1:] == short:
            return True
    return False


def _name_words(text: str) -> list[str]:
    return [w for w in _words(text) if w not in _STREET_NOISE and not w.isdigit()]


def heard(part: str, value: str | None, said: Iterable[str]) -> bool:
    """True when the caller's own words contain this part of the address.

    Lenient on spelling (speech-to-text writes "Lévesque" as "Levesque" or "Lévêque"),
    strict on presence: a city the caller never mentioned is not heard.
    """
    if not value:
        return True
    lines = [s for s in said if s]
    if part in ("street_number", "unit"):
        digits = re.sub(r"\D", "", value)
        if not digits:
            return any(fold(value) in _words(line) for line in lines)
        for line in lines:
            if digits in numbers_in(line) or digits in re.sub(r"\D", "", line):
                return True
            # "douze trente" and "mille deux cent trente" both said in one breath.
            if any(digits in n for n in numbers_in(line)):
                return True
        return False
    if part == "postal_code":
        target = value.replace(" ", "")
        joined = "".join(postal_symbols(line) for line in lines)
        return target in joined or target[:3] in joined and target[3:] in joined
    if part == "province":
        return True  # inferred from the city or the postal code, or said; never asked twice
    wanted = _name_words(value)
    if not wanted:
        return True
    spoken = [w for line in lines for w in _words(line)]
    hits = sum(1 for w in wanted if any(_close(w, s) for s in spoken))
    # "Saint-Jean-sur-Richelieu" said as "Saint-Jean": most of the name is enough.
    return hits >= max(1, (len(wanted) + 1) // 2)


def unheard_parts(address: Address, said: Iterable[str]) -> list[str]:
    lines = list(said)
    if not lines:
        return []  # no transcript to compare with: nothing can be judged
    return [p for p in PARTS if address.get(p) and not heard(p, address.get(p), lines)]


def readback_heard(address: Address, agent_lines: Iterable[str]) -> bool:
    """Did the receptionist say this address aloud (civic number and street name)?"""
    for line in agent_lines:
        if not line:
            continue
        number_ok = heard("street_number", address.street_number, [line])
        name_ok = heard("street_name", address.street_name, [line])
        if number_ok and name_ok and (address.street_number or address.street_name):
            return True
    return False


_UNIT_WORDS = re.compile(r"\b(?:appartement|app|apt|unite|unit|suite|porte|local|bureau)\b")


def parts_said(address: Address, parts: tuple[str, ...], line: str | None) -> bool:
    """Did this agent sentence say each of these parts? Used to confirm a correction
    without reading the whole address again."""
    if not line or not parts:
        return False
    for part in parts:
        if part == "province":
            continue
        # A bare digit could be a time: a unit counts only when it is called one.
        if part == "unit" and not _UNIT_WORDS.search(fold(line)):
            return False
        if not heard(part, address.get(part), [line]):
            return False
    return any(p != "province" for p in parts)


def readback_complete(address: Address, line: str | None) -> bool:
    """Did this one agent sentence say every part of the address on file (number,
    street, unit, city, postal code: each one that is set)? Stricter than
    readback_heard: it can confirm an address read back before it was saved."""
    if not line or not (address.street_number and address.street_name):
        return False
    if address.unit:
        # The unit's digits must be said apart from the civic number's ("1230 ... 4").
        rest = line.replace(address.street_number, " ", 1)
        if not heard("unit", address.unit, [rest]):
            return False
    return all(
        heard(part, address.get(part), [line])
        for part in ("street_number", "street_name", "city", "postal_code")
    )


_DENIALS = (
    "non", "no", "nope", "pas ca", "c est pas ca", "ce n est pas ca", "pas tout a fait",
    "pas exactement", "not quite", "that s wrong", "thats wrong", "wrong", "incorrect",
    "pas correct", "c est faux", "faux", "erreur", "not right", "that s not", "it s not",
)
_AFFIRMATIONS = (
    "oui", "yes", "yeah", "yep", "exact", "exactement", "correct", "c est ca", "c est bien ca",
    "parfait", "en plein", "c est en plein ca", "ouais", "ouin", "right", "that s right", "that s it",
    "absolument", "tout a fait", "sure", "ok", "okay", "d accord", "oui oui", "bien sur",
    "c est beau", "c est correct", "ca marche", "ca me va", "ca va", "ca me convient",
    "certainement", "volontiers", "allez y", "go ahead", "sounds good", "perfect", "great",
    "that works", "works for me", "fine", "good", "please do", "yup",
    "affirmative", "precisement", "en effet", "effectivement", "c est exact", "bon",
    "je confirme", "reservez", "book it",
)


def caller_denied(text: str | None) -> bool:
    """The caller's answer to a read-back starts with a no or a correction."""
    said = " " + fold(text or "") + " "
    for idiom in _POSITIVE_IDIOMS:
        said = said.replace(f" {idiom} ", " oui ")
    head = said[:40]
    if any(f" {a} " in head for a in ("oui", "yes", "yeah", "yep", "exact", "exactement", "correct")):
        if not any(f" {d} " in head for d in ("non", "no", "pas", "not")):
            return False
    return any(f" {d} " in head for d in _DENIALS)


_POSITIVE_IDIOMS = (
    "pas de probleme", "pas de souci", "pas de trouble", "no problem", "no worries", "why not",
    "pas d erreur",
    # Quebec French: "oui, non, c'est ça" is a yes.
    "oui non c est ca", "oui non c est correct", "oui non c est beau", "ben non c est ca",
)
_NEGATIONS = ("pas", "not", "non", "no", "jamais", "never", "nope")


def caller_agreed(text: str | None) -> bool:
    said = " " + fold(text or "") + " "
    for idiom in _POSITIVE_IDIOMS:
        said = said.replace(f" {idiom} ", " ok ")
    if any(f" {n} " in said for n in _NEGATIONS):
        return False  # "ça va pas", "not really"
    return any(f" {a} " in said for a in _AFFIRMATIONS) and not caller_denied(text)


# A yes that goes on to change something ("oui, mais c'est l'appartement 5").
_AMENDMENTS = (
    "mais", "but", "sauf", "except", "plutot", "actually", "par contre", "a la place",
    "instead", "en fait", "pardon", "sorry", "oups", "oops",
)


def caller_amended(text: str | None) -> bool:
    said = " " + fold(text or "") + " "
    return any(f" {a} " in said for a in _AMENDMENTS)


# The caller did not catch it, or asks something back ("Pardon?", "Comment?", "What?").
_UNSURE = ("pardon", "comment", "quoi", "hein", "what", "sorry", "repeter", "repeat", "again", "encore")


def caller_objected(text: str | None) -> bool:
    """The answer to a read-back is not a yes the model may act on: a no, a correction,
    a negation, a question back or a request to repeat. A murmur ("Mm-hm") is not one:
    the model that asked may take it as the yes it heard."""
    raw = (text or "").strip()
    if not raw:
        return False
    said = " " + fold(raw) + " "
    if caller_denied(raw) or caller_amended(raw):
        return True
    cleaned = said
    for idiom in _POSITIVE_IDIOMS:
        cleaned = cleaned.replace(f" {idiom} ", " ok ")
    if any(f" {n} " in cleaned for n in _NEGATIONS):
        return True
    if raw.endswith("?") and not caller_agreed(raw):
        return True
    return any(f" {u} " in said for u in _UNSURE) and not caller_agreed(raw)


# -- what the receptionist reads ------------------------------------------


def keyterms(cfg_city: str | None = None) -> list[str]:
    """Words worth biasing speech-to-text toward on a Québec line, most common first.

    Streets and places alternate: the recogniser takes only the first few dozen
    (voice.stt_extra), and a list of streets alone would leave out every city."""
    streets = [s for s in QUEBEC_STREETS if "-" in s or any(c in s for c in "éèêàçôî")]
    places = [p for p in QUEBEC_PLACES if "-" in p or any(c in p for c in "éèêàçôîÎ")]
    terms = [t for pair in zip_longest(streets, places) for t in pair if t]
    if cfg_city:
        terms.insert(0, cfg_city)
    seen: set[str] = set()
    unique = []
    for term in terms:
        if term not in seen:
            seen.add(term)
            unique.append(term)
    return unique
