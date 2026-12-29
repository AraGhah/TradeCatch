"""Does the caller ask, out loud, to speak with a person? (pure, French and English)

The voice model is told to call `transfer_to_human` at once when a caller asks for a
person, and usually does. This is the check in code behind it: when the model answers
with a question or a promise instead, the agent starts the transfer itself (agent.py).

A false "yes" rings an employee for nothing, so every pattern needs both a wish to
*speak with* (or be put through to) someone and somebody to speak with. "I need someone
to fix my sink", "I spoke to someone yesterday", "are you a real person?" and "can
someone call me back?" are not requests for a transfer.

`caller_intent` sorts the sentences in between. A home-services caller who says "je voudrais
un spécialiste" usually wants one at the house: on 2026-12-28 the model took exactly those
words for a transfer. They are "unclear" (one short question settles it), "send me a
technician" is a "visit", and only asking to *speak* with one is "speak".
"""

from __future__ import annotations

import re
import unicodedata


def _words(text: str | None) -> str:
    """Lowercase words without accents or punctuation: "l'équipe" -> "l equipe"."""
    folded = unicodedata.normalize("NFKD", (text or "").lower())
    plain = "".join(c for c in folded if not unicodedata.combining(c))
    return " ".join(re.findall(r"[a-z0-9]+", plain))


_ADJ_EN = r"(?:(?:real|live|actual|human|physical|different|other) )*"
_PERSON_EN = (
    r"(?:(?:a|an|the|your|some|another|any|one of your) )?" + _ADJ_EN + r"(?:person|persons|people|human|humans|"
    r"human being|someone|somebody|anyone|anybody|agent|representative|rep|operator|"
    r"manager|supervisor|boss|owner|technician|tech|specialist|expert|plumber|electrician|employee|"
    r"attendant|receptionist|team member|member of (?:the|your) team|staff|team|office|"
    r"department|dispatcher|dispatch)"
)
# "I want a ..." asks for the person themselves only with one of these: "I need a
# technician" and "I need someone" ask for the work.
_AGENT_EN = (
    r"(?:(?:a|an|the|your) )?(?:(?:real|live|actual|human) )*"
    r"(?:human|human being|agent|representative|operator|manager|supervisor|"
    r"(?:real|live|actual|human) person)"
)
_PERSON_FR = (
    r"(?:(?:un|une|le|la|l|votre|vos|ton|notre|autre|vrai|vraie|veritable|des|du|"
    r"un de|une de|d) )*"
    r"(?:humain|humaine|etre humain|quelqu un|agent|agente|representant|representante|"
    r"conseiller|conseillere|gerant|gerante|directeur|directrice|patron|patronne|boss|"
    r"proprietaire|proprio|responsable|superviseur|superviseure|technicien|technicienne|specialiste|expert|experte|"
    r"plombier|electricien|employe|employee|receptionniste|repartiteur|prepose|preposee|"
    r"membre de (?:l|votre) equipe|equipe|bureau|departement|service a la clientele|"
    r"vrai monde)"
)
# "personne" alone means "nobody" ("parler à personne"): it needs an article.
_UNE_PERSONNE = r"(?:(?:une|la|autre|vraie|veritable) )+personne(?: (?:reelle|humaine))?"
_QUI_FR = rf"(?:{_PERSON_FR}|{_UNE_PERSONNE})"
_AGENT_FR = (
    r"(?:(?:un|une|le|la|l|votre|vrai|vraie|veritable) )*"
    r"(?:humain|humaine|etre humain|agent|agente|representant|representante|conseiller|"
    r"conseillere|gerant|gerante|superviseur|vraie personne)"
)
# "Donnez-moi un technicien" may be a visit; "donnez-moi quelqu'un" on the phone is not.
_GIVE_FR = rf"(?:{_AGENT_FR}|quelqu un)"
_POLITE = r"(?: (?:please|svp|s il vous plait|s il te plait|now|maintenant|right now))*"
_FILLER = r"(?:(?:uh|um|euh|ok|okay|oui|yes|no|non|bon|please|so|well|just|juste) )*"
# Not a person at the business: the caller's own people, the receptionist herself.
_NOT_A_NAME_EN = (
    r"(?:you|my|him|her|them|his|their|this|that|it|me|us|myself|a|an|the|in|about|"
    r"each|robot|machine|computer|ai|no|nobody)\b"
)
_NOT_A_NAME_FR = (
    r"(?:vous|toi|mon|ma|mes|son|sa|ses|leur|lui|elle|eux|nous|personne|propos|cote|"
    r"un|une|le|la|l|les|cette|ce|robot|partir|nouveau|d)\b"
)

_PATTERNS = tuple(
    re.compile(p)
    for p in (
        # English
        rf"\b(?:speak|talk|speaking|talking|chat) (?:to|with) {_PERSON_EN}\b",
        rf"\b(?:can|could|may|like to|want to|wanna|need to) (?:i )?(?:speak|talk) (?:to|with) (?!{_NOT_A_NAME_EN})[a-z]+",
        r"\b(?:transfer|connect|patch|forward) (?:me|us|my call|this call|the call)\b",
        rf"\b(?:put|pass) (?:me|us) (?:through|on with|over to|to {_PERSON_EN})\b",
        rf"\b(?:get|give) me {_AGENT_EN}\b",
        rf"\b(?:want|need|would like|d like|prefer) {_AGENT_EN}\b",
        rf"\b{_PERSON_EN} (?:there |here |available |else )*(?:that |who |whom )?i (?:can|could|may) (?:speak|talk)\b",
        rf"^{_FILLER}(?:{_AGENT_EN}|transfer){_POLITE}$",
        # French
        rf"\b(?:parler|jaser|discuter) (?:a|avec|au) {_QUI_FR}\b",
        rf"\b(?:veux|voudrais|peux|pourrais|aimerais|puis je) parle (?:a|avec|au) {_QUI_FR}\b",
        rf"\b(?:veux|voudrais|peux|peut on|pourrais|aimerais|puis)(?: je)? parler (?:a|avec) (?!{_NOT_A_NAME_FR})[a-z]+",
        r"\b(?:transferez|transferer|transfere|transferes|transfert|transferts|connectez) (?:moi|nous|mon appel|l appel)\b",
        r"\b(?:me|nous) (?:transferer|transferez|transfere|connecter)\b",
        rf"\b(?:passez|passe|passer) moi (?:a )?{_QUI_FR}\b",
        rf"\bme passer (?:a )?{_QUI_FR}\b",
        rf"\b(?:donnez moi|donne moi|me donner) {_GIVE_FR}\b",
        rf"\b(?:mettez moi|me mettre|mets moi) en (?:contact|communication|ligne|relation)\b",
        rf"\b(?:veux|voudrais|aimerais|prefere|prefererais|besoin d)(?: avoir)? {_AGENT_FR}\b",
        rf"^{_FILLER}(?:{_AGENT_FR}|transfert){_POLITE}$",
    )
)

# Just before the match: the caller does not want it, asks whether they already have it,
# or tells a story about another conversation.
_BEFORE = re.compile(
    r"\b(?:don t|dont|do not|doesn t|not|never|no need|rather not|i can t|i cannot|"
    r"am i|was|were|been|pas|jamais|plus besoin|sans)\b"
)
_BEFORE_WORDS = 4
# "I have to talk to the owner first": the caller's own errand, not a transfer.
_AFTER = re.compile(r"^ (?:of (?:the|my) (?:house|building|unit|condo)|first|before|d abord|avant)\b")

_CANCEL = re.compile(
    r"\b(?:never mind|nevermind|forget it|don t transfer|do not transfer|no transfer|"
    r"laissez faire|laisse faire|laissez tomber|laisse tomber|oubliez ca|oublie ca|"
    r"pas besoin de (?:me )?transfer\w*|(?:me |moi )?transfere[zr]? pas)\b"
)


def wants_person(text: str | None) -> bool:
    """True when this sentence asks to be put through to a person, now."""
    words = _words(text)
    if not words or _CANCEL.search(words):
        return False
    for pattern in _PATTERNS:
        for match in pattern.finditer(words):
            before = " ".join(words[: match.start()].split()[-_BEFORE_WORDS:])
            if _BEFORE.search(before) or _AFTER.match(words[match.end() :]):
                continue
            return True
    return False


# Tradespeople: asked for by name, they may be wanted at the house or on the phone.
_TRADE = re.compile(
    r"\b(?:technicians?|techs?|specialists?|experts?|plumbers?|electricians?|roofers?|painters?|"
    r"contractors?|repair ?man|handyman|carpenters?|"
    r"technicien(?:ne)?s?|specialistes?|expertes?|plombiers?|plombieres?|electricien(?:ne)?s?|"
    r"couvreurs?|peintres?|reparateurs?|entrepreneurs?|menuisiers?|chauffagistes?|frigoristes?)\b"
)
_SOMEONE = re.compile(r"\b(?:someone|somebody|anyone|quelqu un|un gars|une personne)\b")
# Asking for one, rather than mentioning one ("your technician was great").
_WANT = re.compile(
    r"\b(?:need|want|wanna|would like|d like|looking for|get|have|can i|could i|give me|"
    r"veux|voudrais|voudrait|aimerais|aimerait|besoin|faut|faudrait|cherche|avoir|"
    r"donnez moi|donne moi|puis je|est ce que je peux)\b"
)
# What only a visit has: coming over, a time, an appointment, the work itself.
_VISIT = re.compile(
    r"\b(?:send|sent|sending|come|comes|coming|visit|appointment|booking|book|schedule|dispatch|"
    r"fix|repair|replace|install|inspect|look at|take a look|check (?:my|the|our|it)|estimate|quote|"
    r"on site|to my (?:house|home|place|address)|at my (?:house|home|place)|tomorrow|this week|"
    r"next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|"
    r"envoyez|envoyer|envoie|envoies|venir|vienne|viennent|vient|viens|viendrait|visite|"
    r"rendez vous|rdv|deplace|deplacer|se deplacer|passer (?:chez|voir|a la)|passe (?:chez|voir)|"
    r"reparer|repare|fixer|arranger|remplacer|changer|installer|inspecter|regarder|regarde|"
    r"verifier|soumission|estimation|sur place|a domicile|chez (?:moi|nous)|a la maison|demain|"
    r"cette semaine|semaine prochaine|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b"
)
_NOT_WANTED = re.compile(r"\b(?:don t|do not|no longer|pas|plus) (?:need|want|besoin|de|d)\b")
_BARE_TRADE_WORDS = 7


def caller_intent(text: str | None) -> str | None:
    """What a caller who mentions a person is after, in one sentence of theirs:

    "speak"    be put through to someone, now
    "visit"    someone to come to them (an appointment)
    "unclear"  a specialist or technician, without saying which of the two
    None       neither
    """
    if wants_person(text):
        return "speak"
    words = _words(text)
    if not words or _CANCEL.search(words):
        return None
    trade = bool(_TRADE.search(words))
    if not trade and not _SOMEONE.search(words):
        # "Prenez-moi un rendez-vous": a visit, whoever comes.
        return "visit" if re.search(r"\b(?:rendez vous|rdv|appointment)\b", words) else None
    if _NOT_WANTED.search(words):
        return None
    if _VISIT.search(words):
        return "visit"
    if trade and (_WANT.search(words) or len(words.split()) <= _BARE_TRADE_WORDS):
        return "unclear"
    return None


# The receptionist offering to put the caller through ("Voulez-vous que je vous transfère
# à quelqu'un de l'équipe ?"): the caller's "oui" then asks for the transfer.
_OFFER = re.compile(
    r"\b(?:transfer\w*|connect (?:you|vous)|put you through|"
    r"vous (?:transferer|transfere|passer|mettre en (?:contact|relation|communication|ligne)|"
    r"connecter)|(?:parler|jaser) (?:a|avec) (?:quelqu un|un membre|une personne|l equipe|"
    r"un humain|un technicien|un conseiller|someone)|speak (?:to|with) (?:someone|a person|"
    r"a member|the team|a technician))\b"
)
_ACCEPT = re.compile(
    r"^(?:(?:oui|ouais|ouin|yes|yeah|yep|ok|okay|d accord|parfait|bien sur|certainement|"
    r"absolument|volontiers|sure|please|svp|s il vous plait|s il te plait|merci|thanks|"
    r"thank you|go ahead|vas y|allez y|correct|c est correct|avec plaisir|je veux bien|"
    r"ca serait bien|ce serait bien|that would be great|let s do that|oui merci) ?)+$"
)


def asks_visit_or_person(agent_text: str | None) -> bool:
    """The receptionist asked which of the two the caller wants: a visit, or a person on the
    phone now. A bare "yes" to that chooses neither."""
    raw = (agent_text or "").strip()
    words = _words(raw)
    return (
        "?" in raw
        and bool(re.search(r"\b(?:or|ou)\b", words))
        and bool(_OFFER.search(words))
        and bool(_VISIT.search(words))
    )


def offers_transfer(agent_text: str | None) -> bool:
    """The receptionist asked whether the caller wants to be put through to a person."""
    raw = (agent_text or "").strip()
    return "?" in raw and bool(_OFFER.search(_words(raw))) and not asks_visit_or_person(raw)


# The receptionist saying it IS putting the caller through ("Bien sûr, je vous transfère à
# quelqu'un de l'équipe."). On 2026-12-18 15:10 the model said exactly that and never
# called the tool: the caller waited in silence. Code holds the receptionist to its word.
_ANNOUNCE = re.compile(
    r"\b(?:je vous (?:transfere|passe|connecte|mets? en (?:contact|relation|communication|ligne))|"
    r"je vais vous (?:transferer|passer|connecter|mettre en (?:contact|relation|communication|ligne))|"
    r"je transfere (?:votre appel|l appel)|"
    r"i m (?:transferring|connecting) you|i am (?:transferring|connecting) you|"
    r"i ll (?:transfer|connect) you|i will (?:transfer|connect) you|let me (?:transfer|connect) you|"
    r"i ll put you through|transferring (?:you|your call) now)\b"
)
# "Si vous voulez, je vous transfère", "I can't transfer you", "once ..., I'll connect you".
_ANNOUNCE_BEFORE = re.compile(
    r"\b(?:si|if|quand|lorsque|when|once|des que|as soon as|pas|not|never|jamais|"
    r"can t|cannot|unable|impossible|pourrais|could|would)\b"
)
_ANNOUNCE_BEFORE_WORDS = 5


def announces_transfer(agent_text: str | None) -> bool:
    """The receptionist told the caller, as a statement, that it is transferring them now.
    A question is an offer (offers_transfer); a negation or a condition is not a promise."""
    raw = (agent_text or "").strip()
    if not raw or "?" in raw:
        return False
    words = _words(raw)
    for match in _ANNOUNCE.finditer(words):
        before = " ".join(words[: match.start()].split()[-_ANNOUNCE_BEFORE_WORDS:])
        if not _ANNOUNCE_BEFORE.search(before):
            return True
    return False


def accepts_offer(text: str | None) -> bool:
    """A short yes to that offer ("Oui, s'il vous plaît", "Yes please")."""
    words = _words(text)
    return bool(words) and len(words.split()) <= 8 and bool(_ACCEPT.match(words))


def cancels_request(text: str | None) -> bool:
    """The caller changed their mind about being transferred ("laissez faire")."""
    return bool(_CANCEL.search(_words(text)))
