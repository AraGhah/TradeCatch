"""What the agent is told to say at fixed moments (pure, no LiveKit imports).

The words come from TradeCatch (`languageSelect` and `silence` in the agent
config). The fallbacks below only apply when an older server does not send those
blocks. The opening is bilingual and has no keypad menu: the caller's own speech
picks the language (see language.py).

A realtime model speaks in its own voice, so these are *instructions to say
exact text*, with the language each line must be spoken in.
"""

from __future__ import annotations

import re
import unicodedata
from typing import Any, Mapping

from persona import receptionist_name

LANGUAGE_NAMES = {"fr": "Canadian French (Québec)", "en": "North American English"}

_FALLBACK_QUESTION = {
    "fr": "Comment puis-je vous aider ?",
    "en": "How can I help you?",
}
_FALLBACK_CHECK_IN = {"fr": "Êtes-vous toujours là?", "en": "Are you still there?"}
_FALLBACK_GOODBYE = {
    "fr": "Je n'entends plus rien, alors je vais vous laisser. N'hésitez pas à rappeler. Au revoir!",
    "en": "I'm not hearing anything, so I'll let you go. Feel free to call back. Goodbye!",
}
# Spoken when the caller's language is still unclear after two utterances.
_FALLBACK_ASK = (
    {"lang": "fr", "text": "Français ou anglais?"},
    {"lang": "en", "text": "French or English?"},
)
# The one question both the system and the model may ask. Matches what either said.
ASK_MARKERS = ("french or english", "français ou anglais", "francais ou anglais")


def _select(cfg: Mapping[str, Any] | None) -> Mapping[str, Any]:
    return (cfg or {}).get("languageSelect") or {}


def start_language(cfg: Mapping[str, Any] | None) -> str:
    return _select(cfg).get("startLanguage") or "fr"


def enabled_languages(cfg: Mapping[str, Any] | None) -> list[str]:
    return list(_select(cfg).get("languages") or ["fr", "en"])


def _detection(cfg: Mapping[str, Any] | None) -> Mapping[str, Any]:
    return _select(cfg).get("detection") or {}


def _say_exactly(lines: list[tuple[str, str]]) -> str:
    """Instruction that makes the model read lines verbatim, each in its own language."""
    spoken = " ".join(
        f'[{LANGUAGE_NAMES.get(lang, lang)}] "{text}"' for lang, text in lines if text
    )
    return (
        "Say exactly the following, in this order, each part in the language shown, "
        "with a short natural pause between sentences. Add nothing else, then stop and "
        f"wait for the caller: {spoken}"
    )


def say_instruction(language: str, text: str) -> str:
    """Make the model say one fixed line (a check-in, a goodbye) in the given language."""
    return _say_exactly([(language, text)])


def _lines(raw: Any) -> list[tuple[str, str]]:
    """[{"lang": ..., "text": ...}] from the server, ignoring anything malformed."""
    if not isinstance(raw, list):
        return []
    return [
        (str(item.get("lang") or "fr"), item["text"])
        for item in raw
        if isinstance(item, dict) and isinstance(item.get("text"), str) and item["text"].strip()
    ]


def opening_lines(cfg: Mapping[str, Any] | None) -> list[tuple[str, str]]:
    """What the caller hears at pickup: the start language only (Canadian French on a
    bilingual line), no menu: "Bonjour, ici Sophie de <business>. Comment puis-je vous
    aider ?". The caller's own words then decide whether the call goes on in English.

    The server's bilingual opening used to end in English ("Bonjour, ici ... How can I
    help you?"). A French caller then answered right after English, the agent's own
    English could come back as line echo, and the first utterance the recogniser tagged
    English decided the whole call (2026-12-16 calls). The server still sends that
    opening, so its lines in the other language are dropped here, and the question is
    asked in the start language.
    """
    language = start_language(cfg)
    served = _lines(_detection(cfg).get("opening"))
    own = [(lang, text) for lang, text in served if lang == language]
    if own and len(own) == len(served):
        return own  # already one language: a single-language line, or a newer server
    welcome = next((text for _, text in own if not text.rstrip().endswith("?")), None)
    if welcome is None:
        business = ((cfg or {}).get("businessName") or "").strip()
        welcome = introduction(language, receptionist_name(cfg), business)
    return [(language, welcome), (language, opening_question(cfg, language))]


def opening_question(cfg: Mapping[str, Any] | None, language: str) -> str:
    """The owner's opening question in that language (sent as afterChoice), else the default."""
    after = (_select(cfg).get("afterChoice") or {}).get(language) or {}
    question = after.get("question") if isinstance(after, Mapping) else None
    if isinstance(question, str) and question.strip():
        return question.strip()
    return _FALLBACK_QUESTION.get(language, _FALLBACK_QUESTION["fr"])


def introduction(language: str, who: str, business: str) -> str:
    """"Bonjour, ici Lucie de <business>." / "Hello, this is Lucie from <business>." """
    if language == "en":
        return f"Hello, this is {who} from {business}." if business else f"Hello, this is {who}."
    return f"Bonjour, ici {who} de {business}." if business else f"Bonjour, ici {who}."


def opening_instruction(cfg: Mapping[str, Any] | None) -> str:
    """The bilingual greeting, spoken once. The caller's answer decides the language."""
    return _say_exactly(opening_lines(cfg))


def ask_lines(cfg: Mapping[str, Any] | None) -> list[tuple[str, str]]:
    return _lines(_detection(cfg).get("ask")) or [(i["lang"], i["text"]) for i in _FALLBACK_ASK]


def ask_instruction(cfg: Mapping[str, Any] | None) -> str:
    """"Français ou anglais? French or English?" when the caller's language is unclear."""
    return _say_exactly(ask_lines(cfg))


def spoken_ask(text: str | None) -> bool:
    """Did this agent turn already ask which language the caller prefers?"""
    lowered = (text or "").lower()
    return any(marker in lowered for marker in ASK_MARKERS)


# Words a caller uses to name a language, accents and case folded away. A request
# for another language names it ("in English please", "parlez-vous anglais?").
_LANGUAGE_NAMES_SPOKEN = {
    "en": ("english", "anglais"),
    "fr": ("french", "francais"),
}
# Short, frequent words that tell French from English in a sentence the agent said.
_FR_WORDS = frozenset(
    "le la les des du un une est et vous votre vos je nous notre pour avec que qui "
    "pas ne dans sur au aux ce cette ces il elle sont merci bonjour oui non mais "
    "ou quel quelle quand comment pouvez peux puis tres bien aussi chez avez "
    "etes sera serait voici ca suis ai mon ma mes veux voudrais besoin parlez "
    "francais anglais svp plait".split()
)
_EN_WORDS = frozenset(
    "the a an is are you your we our i my for with that this what which when how "
    "can could will would to and it of have has be do does please thank thanks "
    "hello yes no but or there here at in from just get need want speak english "
    "french".split()
)
# A reply needs this many telltale words, and twice as many as the other language's,
# before it counts as spoken in one language. "OK", names and addresses count for nothing.
_REPLY_MIN_HITS = 3
# What the caller says is judged on fewer: "oui, c est ça", "yes it is".
_SPEECH_MIN_HITS = 2

# Said while a detail is being written down. Neutral on purpose: "Parfait." after "ma cave
# est pleine d'eau" is worse than silence.
LISTENING_WORDS = {
    "fr": ("D'accord. ", "Je vois. ", "Entendu. "),
    "en": ("Okay. ", "I see. ", "All right. "),
}


def _fold(text: str) -> str:
    folded = unicodedata.normalize("NFKD", text.lower())
    return "".join(c for c in folded if not unicodedata.combining(c))


def _tokens(text: str) -> list[str]:
    return re.findall(r"[a-z]+", _fold(text).replace("'", " ").replace("’", " "))


def _without_spelling(tokens: list[str]) -> list[str]:
    """Drop runs of two or more single letters: a spelled name or postal code ("A R A",
    "h 2 x 1 y 4") contains "a" and "i", which are also English words. One letter on its
    own ("j'ai", "a leak") is kept."""
    kept: list[str] = []
    run: list[str] = []
    for token in [*tokens, ""]:
        if len(token) == 1:
            run.append(token)
            continue
        if len(run) == 1:
            kept += run
        run = []
        if token:
            kept.append(token)
    return kept


def count_words(text: str | None) -> int:
    """How many words of a transcript can tell a language: no digits, no spelled letters."""
    words = [
        w
        for w in (_fold(part) for part in (text or "").split())
        if re.search(r"[a-z]", w) and not re.search(r"\d", w)
    ]
    letters = [re.sub(r"[^a-z]", "", w) for w in words]
    return len(_without_spelling(letters))


def languages_named(text: str | None) -> set[str]:
    """The languages a sentence names ("anglais", "French"...)."""
    words = set(_tokens(text or ""))
    return {code for code, names in _LANGUAGE_NAMES_SPOKEN.items() if words & set(names)}


# The caller asks for a language out loud. Each pattern captures the language asked
# for; the gaps are short so "talk to someone about my French doors" is no request.
_LANG = r"(english|french|anglais|francais)"
# Up to three words between the verb and the language, none of them a word that makes
# the language an adjective ("about my French drain", "the English contractor").
_GAP = (
    r"(?: (?!(?:my|mon|ma|mes|the|a|an|about|your|votre|vos|son|sa|ses|un|une|des|du|"
    r"de|of|his|her|their|our|notre|nos)\b)[a-z]+){0,3}"
)
_REQUEST_PATTERNS = tuple(
    re.compile(p)
    for p in (
        rf"\b(?:speak|talk|speaking|talking|parler|parlez|parle|parles|parliez){_GAP} {_LANG}\b",
        rf"\b(?:switch|change|changer|passer|continue|continuer|go|back|revenir|retourner|repasser){_GAP} {_LANG}\b",
        rf"\b{_LANG} (?:again |encore |de nouveau )?(?:please|svp|s il vous plait|si possible)\b",
        rf"^(?:(?:uh|um|euh|ok|okay|oui|yes|so|well|bon) )*{_LANG}(?: (?:please|svp|s il vous plait))?$",
    )
)
# "I don't speak French" / "je ne parle pas anglais": the OTHER language is wanted.
_REFUSAL_PATTERNS = tuple(
    re.compile(p)
    for p in (
        rf"\b(?:don t|dont|do not|can t|cant|cannot|doesn t) (?:really |very well |much )?(?:speak|understand|talk) (?:much |very well )?{_LANG}\b",
        rf"\b(?:parle|comprends|comprend|parlons) (?:pas|plus|presque pas) (?:tres bien |bien |beaucoup |vraiment )?(?:l |le |en )?{_LANG}\b",
        # "My French is not great", "mon anglais n'est pas bon": the other one is wanted.
        rf"\b(?:my|mon) {_LANG} (?:is|isn t|isnt|n est|est|is really|is very) (?:not|pas|bad|poor|terrible|rusty|limited|mauvais|nul|pas tres bon|pas bon)\b",
    )
)
_FROM_TO = re.compile(rf"\b(?:from|du|de l|de) {_LANG} (?:to|into|au|a|en|vers l|vers) {_LANG}\b")
# "in English" on its own: a request when the sentence is short or also asks for
# something ("can we do this in English"), not when it describes something ("the label
# is in French", "elle a répondu en anglais").
_IN_LANG = re.compile(rf"\b(?:in|en) {_LANG}\b")
_IN_LANG_SHORT = 5
_ASKING = re.compile(
    r"\b(?:can|could|may|would|rather|prefer|like|want|please|let s|lets|continue|go|switch|"
    r"speak|talk|peut|peux|peuvent|pouvez|pouvons|pourrait|pourriez|pourrions|voudrais|"
    r"aimerais|aime mieux|prefere|prefererais|veux|svp|plait|continuer|continuons|parler|"
    r"parlez|parle|parlons|revenir|retourner|passer|passe)\b"
)
_DESCRIBES = re.compile(
    r"\b(?:is|was|are|were|it s|written|manual|label|sign|email|letter|est ecrit|ecrit|etait|"
    r"sont|manuel|etiquette|affiche|courriel|lettre|facture|invoice) (?:\w+ ){0,2}(?:in|en) "
)
_LANG_CODE = {"english": "en", "anglais": "en", "french": "fr", "francais": "fr"}


def language_request(text: str | None) -> str | None:
    """"en" or "fr" when the caller asks to be spoken to in that language ("in English
    please", "parlez-vous anglais?", "I don't speak French"), else None. Naming a
    language is not enough ("my French doors", "un accent anglais")."""
    folded = " ".join(_tokens(text or ""))
    if not folded:
        return None
    for pattern in _REFUSAL_PATTERNS:
        refused = {_LANG_CODE[m] for m in pattern.findall(folded)}
        if len(refused) == 1:
            (code,) = refused
            return "fr" if code == "en" else "en"
    if len(languages_named(text)) > 1:
        # "Je parle français et anglais" asks for nothing; "from French to English" does.
        moved = _FROM_TO.search(folded)
        return _LANG_CODE[moved.group(2)] if moved else None
    asked: set[str] = set()
    for pattern in _REQUEST_PATTERNS:
        asked |= {_LANG_CODE[m] for m in pattern.findall(folded)}
    if (len(folded.split()) <= _IN_LANG_SHORT or _ASKING.search(folded)) and not _DESCRIBES.search(
        folded
    ):
        asked |= {_LANG_CODE[m] for m in _IN_LANG.findall(folded)}
    return asked.pop() if len(asked) == 1 else None


def is_refusal(text: str | None) -> bool:
    """The answer opens with a no ("Non, en anglais c'est correct", "no thanks")."""
    return _tokens(text or "")[:1] in (["no"], ["non"], ["nope"])


def switched_instruction(language: str) -> str:
    """The reply right after the caller asked for a language: in that language, now."""
    name = LANGUAGE_NAMES.get(language, language)
    return (
        f"The caller just asked to speak {name}. Of course you can: you speak French and "
        f"English. Answer them now in {name}, and keep speaking {name} from now on: "
        "acknowledge in a few words, then carry on with what you were doing or the question "
        "you were on, using everything they already told you. Do not greet again and do not "
        "repeat details."
    )


def reply_language(text: str | None, *, min_hits: int = _REPLY_MIN_HITS) -> str | None:
    """"fr" or "en" when a sentence the agent said is plainly in that language, else
    None (too short, mixed, or only names and numbers)."""
    raw = text or ""
    tokens = _without_spelling(_tokens(raw))
    fr = sum(1 for t in tokens if t in _FR_WORDS)
    en = sum(1 for t in tokens if t in _EN_WORDS)
    # Accented letters are French evidence the word lists cannot see.
    fr += min(2, len(re.findall(r"[éèêàçùûôîï]", raw.lower())))
    if fr >= min_hits and fr >= 2 * max(en, 1):
        return "fr"
    if en >= min_hits and en >= 2 * max(fr, 1):
        return "en"
    return None


def speech_language(text: str | None) -> str | None:
    """The language of what the caller said, from the words the recogniser wrote: a
    second opinion beside its language tag, which on phone audio is often wrong on short
    speech. Callers answer in short sentences, so two telltale words are enough."""
    return reply_language(text, min_hits=_SPEECH_MIN_HITS)


# Both languages are always on offer: a standing rule that named one language only
# ("speak only English") was read by the realtime model as a limit, and it told a
# French caller it could only help in English (2026-12-16). Every rule says both.
_BOTH = (
    "You speak Canadian French (Québec) and North American English fluently, and this line "
    "offers both: never tell a caller that you can only speak one language, that a language "
    "is not supported or that you cannot switch. "
)
_SWITCH = (
    "When the caller asks for the other language, switch at once: same voice, same "
    "conversation, everything they already told you kept, no greeting, no comment about "
    "languages. "
)
# One language for the whole call: the realtime voice otherwise follows any sentence,
# name or street of the other language it thinks it hears.
_STAY = (
    "Stay in {name} for the rest of the call, in every reply: after a tool result, a pause, a "
    "hard question, a name, a street, a spelled word, a number, an accent or a borrowed word. "
    "Only the caller ASKING for the other language changes it. If they go on in full sentences "
    "of the other language without asking, ask them once, in that language, whether they would "
    "like to continue in it, and change only if they say yes. "
)


def language_directive(
    language: str | None, *, detecting: bool = True, confirmed: bool = True
) -> str:
    """Appended to the business instructions; replaced when the language changes.

    `confirmed` is False while the call is in its start language only because the
    greeting was: the caller has not said a clear sentence yet, so an English caller is
    answered in English from their first words, without waiting for the detector.
    """
    if language is None or not confirmed:
        start = LANGUAGE_NAMES.get(language or "fr", language or "fr")
        return (
            "# LANGUAGE OF THIS CALL\n"
            + _BOTH
            + f"The call starts in {start}: your greeting was in {start}. Reply in the "
            "language the caller speaks to you: if they answer in English, reply in North "
            "American English; if they answer in French, reply in Canadian French (Québec). "
            + "Do not change because of an accent, a borrowed word or a name. Once the caller "
            "has settled into one language, stay in it until they ask for the other. "
            + _SWITCH
            + "Never repeat the greeting. "
            + _tool_rule(detecting)
            + "This section overrides any language rule in the business prompt. "
            "A later LANGUAGE UPDATE replaces this section."
        )
    name = LANGUAGE_NAMES.get(language, language)
    return (
        "# LANGUAGE OF THIS CALL\n"
        + _BOTH
        + f"The call is in {name}. This overrides any starting language and any rule about "
        "changing language in the business prompt. "
        + _STAY.format(name=name)
        + _SWITCH
        + _tool_rule(detecting)
        + "If the caller speaks a language this line does not offer, say in French and in "
        "English that you can help in either, and ask which they prefer. "
        "Never repeat the greeting. "
        "A later LANGUAGE UPDATE replaces this section."
    )


def _tool_rule(detecting: bool) -> str:
    if detecting:
        return (
            "TradeCatch also listens to the caller and sends a LANGUAGE UPDATE when the "
            "call's language is settled or changes. When the caller asks for the other "
            "language, call set_language and answer in that language right away. "
        )
    return (
        "Switch, by calling set_language, when the caller asks for the other language; then "
        "carry on with what you were doing. "
    )


def language_update(language: str) -> str:
    """A standing rule added mid-call, for a voice model whose instructions are fixed."""
    name = LANGUAGE_NAMES.get(language, language)
    return (
        "# LANGUAGE UPDATE\n"
        f"The caller has chosen {name}: the call is in {name}. This replaces the "
        "LANGUAGE OF THIS CALL section, any earlier language update and any starting language "
        f"in the business prompt. From now on reply in {name}, including the business details "
        "you read from your instructions. Carry on from where the conversation is, with "
        "everything the caller already told you; do not greet again. "
        + _STAY.format(name=name)
        + _BOTH
    )


def language_drift_update(language: str) -> str:
    """A standing rule added when the voice model answered in the wrong language."""
    name = LANGUAGE_NAMES.get(language, language)
    return (
        "# LANGUAGE CORRECTION\n"
        f"You are not answering in {name}, but the call is in {name} and the caller has not "
        f"asked to change. Speak {name} from your very next words on. Do not apologise for it "
        "or mention languages; just carry on with the conversation."
    )


def detection_unavailable_update() -> str:
    """A standing rule added mid-call when automatic language detection stops working."""
    return (
        "# LANGUAGE UPDATE\n"
        "Automatic language detection is not available on this call. Keep the language the "
        "call is in. Switch, by calling set_language, when the caller asks for the other "
        "language. If you cannot tell which "
        'language they speak, say exactly "Français ou anglais? French or English?" once.'
    )


def silence_texts(cfg: Mapping[str, Any] | None, language: str) -> tuple[str, str]:
    """(check-in, goodbye) in the call's language."""
    silence = (cfg or {}).get("silence") or {}
    check_in = (silence.get("checkIn") or {}).get(language) or _FALLBACK_CHECK_IN.get(language, _FALLBACK_CHECK_IN["fr"])
    goodbye = (silence.get("goodbye") or {}).get(language) or _FALLBACK_GOODBYE.get(language, _FALLBACK_GOODBYE["fr"])
    return check_in, goodbye


def quiet_instruction(cfg: Mapping[str, Any] | None, language: str | None, kind: str) -> str:
    """The check-in or goodbye ("check_in" / "goodbye"), in the call's language.

    Before the language is known the line is spoken in both languages, start language first.
    """
    index = 0 if kind == "check_in" else 1
    if language:
        line = say_instruction(language, silence_texts(cfg, language)[index])
    else:
        first = start_language(cfg)
        order = [first] + [lang for lang in enabled_languages(cfg) if lang != first]
        line = _say_exactly([(lang, silence_texts(cfg, lang)[index]) for lang in order[:2]])
    if kind != "check_in":
        return line
    # A realtime voice says a queued line when it next can, which may be after the caller
    # spoke over it or answered: the condition keeps a stale check-in from being said.
    return (
        "ONLY IF the caller has said nothing at all since your last words. If the caller has "
        "spoken since then, even a few words, or starts speaking now, do NOT say this: reply "
        "to what they said instead. " + line
    )


# Words of a "can you still hear me?" check-in, folded; the configured lines are added.
_CHECK_IN_MARKERS = ("toujours la", "still there", "m'entendez", "hear me", "allo?")


def _fold(text: str) -> str:
    return (
        unicodedata.normalize("NFKD", text or "")
        .encode("ascii", "ignore")
        .decode()
        .lower()
        .replace("’", "'")
    )


def is_check_in(text: str | None, cfg: Mapping[str, Any] | None = None) -> bool:
    """Is this agent turn a "are you still there?" check-in (and nothing more)?"""
    folded = _fold(text or "").strip()
    if not folded or len(folded) > 120:
        return False
    markers = list(_CHECK_IN_MARKERS)
    for language in ("fr", "en"):
        configured = _fold(silence_texts(cfg, language)[0]).strip(" ?!.")
        if configured:
            markers.append(configured)
    return any(m in folded for m in markers)


def caller_language(lines: list[str]) -> str | None:
    """The language the caller has been speaking, when their recent turns agree."""
    found = [lang for lang in (reply_language(t) for t in lines[-3:]) if lang]
    if found and all(lang == found[-1] for lang in found[-2:]):
        return found[-1]
    return None


def silence_settings(cfg: Mapping[str, Any] | None) -> tuple[float, int]:
    """(seconds before the first check-in, check-ins before the goodbye)."""
    silence = (cfg or {}).get("silence") or {}
    seconds = silence.get("checkInSeconds")
    check_ins = silence.get("maxCheckIns")
    return (
        float(seconds) if isinstance(seconds, (int, float)) and seconds > 0 else 8.0,
        int(check_ins) if isinstance(check_ins, int) and check_ins >= 0 else 1,
    )


def answer_caller_instruction(language: str | None) -> str:
    """The caller answered and nothing came back: reply to them, never "are you there?"."""
    spoken = (
        f"in {LANGUAGE_NAMES.get(language, language)}"
        if language
        else "in the language the caller speaks"
    )
    return (
        "The caller already answered you a moment ago and is waiting for you. Reply now, "
        f"{spoken}, to what they just said: acknowledge it briefly and carry on with the next "
        "step. Do not ask whether they are still there, do not greet again and do not repeat "
        "a question they already answered. If they asked you to wait, just say you are here "
        "and to take their time."
    )


def visit_or_person_instruction(language: str, *, can_transfer: bool = True) -> str:
    """The caller wants "a specialist": at the house, or on the phone?"""
    if can_transfer:
        fr = "Voulez-vous qu'un spécialiste se déplace chez vous, ou parler à quelqu'un maintenant?"
        en = "Would you like someone to come to you, or to speak with someone now?"
    else:
        fr = "Voulez-vous un rendez-vous chez vous, ou plutôt que l'équipe vous rappelle?"
        en = "Would you like a visit at your place, or would you rather have the team call you back?"
    return (
        "NOT transferred: the caller has not said whether they want a visit or to speak with "
        f'someone now. Ask only this, in {LANGUAGE_NAMES.get(language, language)}, in your own '
        f'words, and wait: "{en if language == "en" else fr}" Say nothing about transferring. If '
        "they want a visit, take the request and the appointment. If they want to speak with "
        "someone now, call transfer_to_human."
    )


def visit_not_transfer_instruction(language: str) -> str:
    """The caller asked for someone to come: the model reached for the transfer."""
    return (
        "NOT transferred: the caller asked for someone to come to them, not to speak with "
        "someone on the phone. Say nothing about transferring and do not apologize. Reply in "
        f"{LANGUAGE_NAMES.get(language, language)}: carry on with the visit, asking the one next "
        "thing you need (what is wrong, if they have not said; otherwise the next missing detail)."
    )


def missed_words_instruction(language: str) -> str:
    """The caller said something in this language that never reached the transcript."""
    return (
        f"The caller just said something in {LANGUAGE_NAMES.get(language, language)} and you did "
        f"not catch it. In {LANGUAGE_NAMES.get(language, language)} only, in one short sentence, "
        "apologize and ask them to say it again. Do not guess what it was and do not greet again."
    )


def memo_update(on_file: str) -> str:
    """What the caller already gave, restated as a standing rule (long call, reconnect)."""
    return (
        "# WHAT THE CALLER ALREADY GAVE YOU\n"
        f"{on_file} Carry on from where the conversation is; never ask again for any of "
        "this, and do not read it back or mention this note. Only ask for what is missing, "
        "and confirm what is not confirmed yet."
    )


def resume_instruction(language: str | None, on_file: str) -> str:
    """Picking the call back up after the voice session failed: short, no greeting."""
    spoken = (
        f"in {LANGUAGE_NAMES.get(language, language)}"
        if language
        else "in French, then the same in English"
    )
    return (
        f"The line had a short technical problem. Say, {spoken}, in one short sentence, "
        "sorry, there was a small problem on the line, and that you are listening, then carry "
        "on exactly where the conversation stopped. Do not greet or introduce yourself again. "
        f"{on_file}"
    )
