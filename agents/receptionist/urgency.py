"""How urgent the caller says their request is (pure, no LiveKit imports).

Three levels, kept apart on purpose:

  emergency   someone or the home is in danger now: gas smell, fire or smoke, a CO
              alarm, water pouring in, sparks, an injury, an intruder, no heat in
              dangerous cold. (The receptionist gives the 911 advice.)
  urgent      the caller needs someone soon but nobody is in danger, said directly or
              not: "it's sort of urgent", "I need someone as soon as possible",
              "c'est quand même urgent", "j'aurais besoin de quelqu'un rapidement".
  not_urgent  the caller said it can wait: "no rush", "pas pressé".

Until the caller says something about it the level is unknown (None): it is never
guessed. Once set, the level is kept for the whole call and only an explicit later
statement changes it ("finalement, ce n'est pas urgent"); an emergency is never
lowered. The caller's own words that set it are kept as the reason, so the owner's
recap can say WHY it is urgent.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

EMERGENCY = "emergency"
URGENT = "urgent"
NOT_URGENT = "not_urgent"
_RANK = {None: 0, NOT_URGENT: 1, URGENT: 2, EMERGENCY: 3}


def _normalize(text: str) -> str:
    # "œ" has no plain-letter decomposition: "œufs" would lose its first letter.
    text = unicodedata.normalize("NFD", text.lower().replace("œ", "oe"))
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    text = text.replace("’", "'").replace("-", " ")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9' ]", " ", text)).strip()


def _any(patterns: list[str]) -> re.Pattern[str]:
    return re.compile(r"\b(?:" + "|".join(patterns) + r")\b")


# What kind of danger. The first group threatens people: get out, call 911. The second
# threatens the home and may be stopped by the caller ("shut the water off").
GAS = "gas"
CARBON_MONOXIDE = "carbon_monoxide"
FIRE = "fire"
ELECTRICAL = "electrical"
MEDICAL = "medical"
INTRUSION = "intrusion"
COLLAPSE = "collapse"
WATER = "water"
COLD = "cold"
STATED = "stated"  # "this is an emergency", without saying what
LIFE_KINDS = frozenset({GAS, CARBON_MONOXIDE, FIRE, ELECTRICAL, MEDICAL, INTRUSION, COLLAPSE})
EVACUATE_KINDS = frozenset({GAS, CARBON_MONOXIDE, FIRE})

_PERSON = (
    r"(?:someone|somebody|he|she|i'?m|i|(?:my|our) (?:husband|wife|son|daughter|kid|child|baby|"
    r"mom|mum|mother|dad|father|friend|brother|sister|roommate|neighbou?r|worker|employee|"
    r"grandmother|grandfather|partner|coworker)"
    r"|quelqu'un|il|elle|(?:mon|ma|notre) (?:mari|femme|fils|fille|enfant|bebe|mere|pere|ami|amie|"
    r"frere|soeur|voisin|voisine|coloc|employe|conjoint|conjointe|collegue|grand mere|grand pere))"
)
_APPLIANCE_EN = (
    r"(?:panel|outlet|breaker|breakers|furnace|wires?|wiring|heater|box|dryer|stove|oven|switch|"
    r"plug|socket|appliance|baseboard|motor|unit|dishwasher|microwave|charger)"
)
_APPLIANCE_FR = (
    r"(?:panneau|prise|fournaise|fils?|secheuse|plinthe|calorifere|chauffe eau|breaker|moteur|"
    r"disjoncteur|four|poele|lave vaisselle|interrupteur|thermopompe|chargeur|boite)"
)

# Danger right now, by kind. Kept to words that describe it happening: "my fireplace
# needs cleaning" is not a fire, "a gas stove quote" is not a leak.
_DANGERS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        GAS,
        _any(
            [
                r"smell(?:s|ed|ing)? (?:(?:of|like|some|a|an|any|the|strong|slight|bit|faint|natural|lot|"
                r"kind) )*(?:gas|propane)(?! (?:stoves?|ranges?|grills?)\b)",
                r"(?:smell|odou?r|whiff|scent|stink) of (?:natural |propane )?(?:gas|propane)",
                r"(?:gas|propane) (?:smell|odou?r|leaks?|leakage|fumes)(?! detect)",
                r"leaking (?:natural )?(?:gas|propane)",
                r"(?:gas|propane)(?: line| pipe| tank| meter)? (?:is |was |'s |has )?(?:been )?"
                r"(?:leaking|escaping|hissing|broken|ruptured|cut)",
                r"(?:hit|cut|broke|ruptured|punctured) (?:a |the |our |my )?(?:natural )?gas (?:line|pipe)",
                r"rotten eggs?|sulphur|sulfur",
                r"(?:think|there'?s|there is|have|got|full of) (?:some |a lot of )?gas (?:in|inside|all over|everywhere)",
                r"(?:hissing|whistling)(?: [\w']+){0,4} gas|gas(?: [\w']+){0,3} (?:hissing|whistling|smells?)",
                r"(?:reeks?|stinks?|stinking|smells) (?:of |like )?(?:\w+ )?(?:gas|propane)",
                r"(?:pue|empeste) (?:(?:le|du|fort|comme) )*(?:gaz|propane)|gaz(?: [\w']+){0,3} (?:siffle|sent fort|pue)|siffle(?: [\w']+){0,3} gaz",
                r"(?:ca |elle |il )?(?:sent|sens|sentait|sentent|sentons|senti|sentir) "
                r"(?:(?:le|du|un|peu|fort|comme|une|odeur|de|beaucoup|vraiment|tres|encore|drolement) )*"
                r"(?:gaz|propane)",
                r"odeurs? (?:\w+ )?(?:de |du )(?:gaz|propane)",
                r"fuites? (?:de |du )?(?:gaz|propane)(?! detect)",
                r"gaz (?:qui )?(?:fuit|s'echappe|sort|leake|coule)",
                r"(?:accroche|coupe|perce|brise|casse) (?:la |une |le |un )?(?:ligne|conduite|tuyau) (?:de |a )gaz",
                r"oeufs? pourris?|oeuf pourri",
            ]
        ),
    ),
    (
        CARBON_MONOXIDE,
        _any(
            [
                r"(?:carbon monoxide|co|c o|monoxyde(?: de carbone)?)(?: [\w']+){0,6} "
                r"(?:going off|goes off|went off|beeping|beeps|ringing|rings|screaming|sounding|"
                r"alarming|won't stop|keeps|sonne|sonnent|sonner|bipe|crie|hurle|part|parti|"
                r"declenche|s'est declenche|arrete pas|(?:vient|viennent) de (?:partir|sonner|se declencher))",
                r"(?:alarm|detector|alarme|detecteur) (?:for |de |du )?(?:carbon monoxide|co|monoxyde)(?: [\w']+){0,4} (?:went|going|goes|rang|ringing|beeping|sonne|part)",
                r"(?:carbon monoxide|co) (?:poisoning|leak)|(?:fuite|intoxication)(?: [\w']+)? (?:de |au )monoxyde",
            ]
        ),
    ),
    (
        FIRE,
        _any(
            [
                r"explosion|(?:blew|blown) up|(?:furnace|boiler|stove|panel|dryer|transformer)(?: [\w']+){0,2} exploded|"
                r"(?:fournaise|chaudiere|poele|panneau|secheuse|transformateur)(?: [\w']+){0,3} (?:explosee?|saute dans les airs)",
                # Not equipment named after the danger: "a fire pit", "a fire extinguisher".
                r"(?:there'?s|there is|there was|a|on|caught|catching|electrical|kitchen|house|grease|oven|"
                r"chimney|dryer|small|big) fire"
                r"(?! (?:pits?|extinguishers?|inspections?|wood|doors?|damage|alarms?|places?|"
                r"sprinklers?|escapes?|codes?|departments?|rated|hydrants?|table|resistant|safety)\b)",
                r"fire (?:in|inside|under|behind) (?:my|the|our)|fire is (?:spreading|getting)",
                r"(?:house|home|kitchen|garage|roof|wall|building|apartment|basement|shed|" + _APPLIANCE_EN[3:-1] + r") "
                r"(?:is |'s |are )?burning|burning down|in flames|flames? (?:coming|shooting|are|in|from|everywhere)",
                r"(?:le )?feu (?:est |s'est |a )?(?:pogne|pris|parti|commence|declare)",
                r"(?:making|producing|throwing|blowing|puffing) (?:\w+ )?smoke|(?:smells?|smelling) (?:hot|burnt|burned)|smouldering|smoldering",
                r"(?:ca|elle|il) (?:boucane|fume)(?! (?:une?|la|des|du|pas|dehors)\b)",
                r"(?:fait|sort|crache) (?:de la |plein de |une )?(?:fumee|boucane)",
                r"on feu|en feu|(?:il y a|y a|ya|j'ai|on a) (?:eu )?(?:le |du |un )?(?:petit |gros )?feu"
                r"(?! (?:rouge|vert|jaune|de circulation|de camp|de foyer)\b)",
                r"(?:pris|prend|prendre|pogne|passe) (?:en |le |au )feu|debut (?:de |d')(?:feu|incendie)",
                r"(?:il y a|y a|c'est|debut d'|un) ?(?:un )?incendie|des flammes|flammes (?:qui|dans|sortent)",
                r"(?:maison|cuisine|garage|toit|mur|batisse|immeuble|duplex|cabanon|sous sol|appartement|"
                r"logement|chalet|" + _APPLIANCE_FR[3:-1] + r")(?: electrique)? (?:est en train de |qui |se )?brule(?:nt|r)?",
                r"en train de bruler",
                r"burning (?:smell|odou?r|plastic|wires?|rubber|electrical)",
                r"smell(?:s|ed|ing)? (?:(?:of|like|some|something|something's|a|strong|electrical|plastic) )*"
                r"(?:burning|burnt|burned|smoke|smoky)|something(?:'s| is) burning",
                r"(?:sent|sens|sentait|sentent) (?:(?:le|la|du|de|un|peu|fort|comme|une|odeur|vraiment|plastique|fil) )*"
                r"(?:brule|bruler|boucane|fumee|chauffe|roussi|cramer|crame)",
                r"odeurs? (?:\w+ )?(?:de |du )(?:plastique )?(?:brule|fumee|boucane|roussi)",
                r"(?:there'?s|there is|full of|lots of|see|seeing|black|thick|white) smoke"
                r"(?! (?:detectors?|alarms?)\b)",
                r"smoke (?:is |was )?(?:coming|pouring|everywhere|billowing|filling|rising|in (?:the|my|our)|from)",
                r"(?:de la|plein de|beaucoup de) (?:grosse )?(?:fumee|boucane)|(?:fumee|boucane) (?:qui sort|noire|partout)",
                _APPLIANCE_EN + r" (?:is |are |'s |keeps |just |started |was )*smoking",
                _APPLIANCE_FR + r"(?: electrique)? (?:qui |est en train de |se met a |a commence a )?(?:fume|fument|fumer|boucane|boucaner)",
                r"(?:fire|smoke) (?:alarm|alarms|detector|detectors)(?: [\w']+){0,2} (?:going off|went off)",
                r"(?:alarme|detecteur|avertisseur) (?:de |d')(?:feu|fumee|incendie)(?: [\w']+){0,2} (?:sonne|sonnent|part|declenche)",
            ]
        ),
    ),
    (
        ELECTRICAL,
        _any(
            [
                r"sparks?(?! plugs?\b)|sparking|sparked|etincelles?|fait des flammeches|flammeches|arcing",
                r"electrocut\w+",
                r"(?:got|gotten|been|was|get|getting) (?:badly |really |a |an |bad |big |electric |electrical )*"
                r"(?:shocked|zapped|shock)",
                r"(?:pris|recu|recois|prends?|pogne|eu) (?:un |des |une )?(?:gros |petits? )?(?:chocs?|decharges?)(?: electriques?)?",
                r"live wires?|(?:downed|fallen) (?:power |electrical )?(?:line|wire)|(?:power|electrical) line (?:is |has )?(?:down|fallen|fell)",
                r"fils? (?:electriques? |d'hydro )?(?:est |sont )?(?:tombes?|a terre|par terre|denudes?|arraches?)",
                r"(?:water|eau)(?: [\w']+){0,6} (?:electrical panel|breaker (?:panel|box)|panneau electrique|outlets?|prises?)",
            ]
        ),
    ),
    (
        MEDICAL,
        _any(
            [
                r"heart attack|having a stroke|crise (?:cardiaque|de coeur)|(?:fait|faire|fais) un avc",
                r"(?:not|isn't|won't|can't) (?:moving|move|responding|respond|wake up|waking up)|unresponsive",
                r"(?:bouge|repond|reveille|reagit) (?:plus|pas)(?! (?:au telephone|aux|a mes|le|la))",
                r"unconscious|passed out|fainted|inconscient(?:e|s)?|perdu connaissance|sans connaissance",
                r"(?:not|isn't|can't|cannot|stopped|trouble|difficulty) breath(?:e|ing)|respire(?:nt|r)? (?:pas|plus|mal)|misere a respirer",
                _PERSON + r" (?:just |has |have |a |s'est |vient de )?(?:collapsed|collapse|effondree?|s'effondrer)",
                r"(?:bleeding|saigne|saignait) (?:badly|a lot|heavily|everywhere|beaucoup|fort|abondamment|partout)",
                _PERSON + r" (?:is |got |was |am |est |s'est |a ete |has been |fell and is |fell and got )?"
                r"(?:badly |seriously |really |gravement |serieusement )?(?:hurt|injured|blessee?|trapped)",
                _PERSON + r" (?:is |got |was |am |est |s'est |a ete |has been )"
                r"(?:badly |seriously |really |gravement |serieusement )?(?:burned|burnt|brulee?|coincee?)",
                r"(?:stuck|trapped|coincee?s?|pris|prise) (?:in|inside|under|dans|sous) (?:the |an |l'|un |une |le |la )?"
                r"(?:elevator|ascenseur|rubble|debris|fire)",
                r"overdos\w+|choking|s'etouffe",
            ]
        ),
    ),
    (
        INTRUSION,
        _any(
            [
                r"(?:someone|somebody|they|people|a (?:guy|man)|he)(?: [\w']+){0,2} (?:breaking in|break in|broke in|breaking into|break into|broke into)(?! two| half| pieces)",
                r"(?:someone|somebody|a stranger|an intruder) (?:is |'s )?(?:in|inside) (?:my|our|the) (?:house|home|apartment|basement)",
                r"intruders?|burglars?(?! alarm)|(?:being|getting|just got) robbed",
                r"(?:trying|tried|tries) to (?:get|force|kick|smash|come|climb) (?:his |her |their )?(?:way )?(?:in(?:to)?|the door|through)(?! touch| contact)",
                r"(?:quelqu'un|du monde|un gars|un homme)(?: [\w']+){0,3} (?:essaie|essaye|essaient|tente) (?:d'|de )(?:entrer|rentrer|defoncer|forcer)",
                r"par effraction|(?:un|des) (?:voleurs?|cambrioleurs?)|(?:fait|faire|en train de se faire) (?:cambrioler|defoncer)",
                r"(?:quelqu'un|du monde)(?: [\w']+){0,3} (?:defonce|entrer de force|rentrer de force)",
            ]
        ),
    ),
    (
        COLLAPSE,
        _any(
            [
                r"(?:ceiling|roof|wall|floor|balcony|deck|foundation)(?: [\w']+){0,3} (?:collaps\w+|cav(?:ed|ing|es?) in|falling down|about to fall|fell (?:down|in|on))",
                r"(?:plafond|toit|mur|balcon)(?: [\w']+){0,4} en train de tomber",
                r"(?:plafond|toit|mur|plancher|balcon|galerie|fondation)(?: [\w']+){0,5} (?:effondree?|s'effondre|s'effondrer|tombe|tomber|ecroulee?|s'ecroule)(?! en panne)",
            ]
        ),
    ),
    (
        WATER,
        _any(
            [
                r"(?:basement|house|kitchen|garage|cellar|bathroom)(?: [\w']+){0,2} (?:full of|under|underwater)(?: water)?|"
                r"(?:sous sol|cave|maison|cuisine|garage)(?: [\w']+){0,2} (?:plein|pleine|rempli|remplie) d'eau",
                r"eau (?:qui )?(?:rentre|entre|coule|sort) (?:par|dans|en dedans|de partout)|(?:ca|eau) monte (?:vite|encore|toujours)",
                r"water(?: is|'s| was| keeps| just| started)* (?:pouring|gushing|spraying|shooting|spurting|rushing|rising|filling|everywhere|"
                r"flowing (?:in|into|everywhere)|coming (?:through|in|into|down|up|out) (?:the |my |from |of |everywhere|through |into |fast)*)",
                r"(?:water|sewage|it)(?:'s| is| keeps| was)? (?:coming|backing|bubbling|rising|leaking|pouring|dripping|running) (?:up|down|out|in|through) (?:\w+ )?(?:the |my |from |of )*(?:\w+ )?(?:floor|ceiling|light|lights|walls?|drain|roof|door|stairs|basement)",
                r"(?:overflowing|overflowed|leaking|running|spraying|gushing|coming|dripping)(?: [\w']+){0,4} (?:won't|will not|doesn't|not|can't) (?:stop|shut|turn)",
                r"(?:deborde|coule|fuit|sort|pisse)(?:nt)?(?: [\w']+){0,4} (?:arrete(?:nt)? (?:pas|plus)|sans arret)|arrete(?:nt)? (?:pas|plus) de (?:couler|monter|deborder|sortir|rentrer)",
                r"(?:pleut|mouille) (?:dans|en dedans)|eau (?:descend|degouline|tombe|rentre|sort|coule)(?: [\w']+){0,2} (?:plafond|murs?|plancher|lumieres?|luminaire|escalier)",
                r"(?:filling|filled|fills) (?:up )?with water|(?:inches|feet|foot|pouces|pieds|pied) (?:of |d')(?:water|eau)",
                r"burst (?:water )?(?:pipe|tank|hose)|(?:pipes?|hose|tank|water heater|water main|toilet|valve)"
                r"(?: [\w']+){0,4} (?:burst|exploded|blew|ruptured)|leak(?:s|ing)? (?:pouring|gushing|spraying)",
                r"can'?t (?:stop|shut|turn) (?:off )?(?:the |my )?(?:main |water)",
                r"(?:toilette|bain|laveuse|evier|lavabo)(?: [\w']+){0,3} deborde(?: [\w']+){0,3} (?:coule|partout)",
                r"(?:l'?)?eau (?:[\w']+ ){0,4}(?:partout|a grandeur|monte|gicle|pisse|envahit|a flots?)",
                r"(?:coule|coulait|sort|rentre|entre|gicle|pisse|revole) (?:\w+ )?(?:partout|a flots?|a grande eau)",
                r"eau (?:qui )?(?:[\w']+ ){0,2}(?:sort|rentre|entre|coule|tombe) (?:du |par le |par la |dans le |dans la |des )"
                r"(?:plafond|toit|mur|murs|sous sol|cave|plancher)",
                r"(?:tuyau|tuyaux|chauffe eau|reservoir|tank|valve|conduite|boyau)(?: [\w']+){0,4} (?:pete|petee?s?|eclatee?s?|explosee?s?|creve|lache|fendu)",
                # Not "flood lights" (outdoor lighting).
                r"flood(?:ing|ed|s)?(?! (?:lights?|insurance|zone|damage|sensors?|plain|prevention)\b)",
                r"inond(?:e|ee|es|ees|ation|ations|er)|degat d'eau majeur",
                r"nage dans l'eau|piscine dans (?:le|mon) sous sol",
            ]
        ),
    ),
    (
        STATED,
        _any(
            [
                r"(?:this is|it'?s|it is|that'?s|i have|we have|i'?ve got|we'?ve got|there'?s|having) "
                r"(?:(?:an?|like|really|definitely|kind|sort|of|real|total|big|huge|plumbing|electrical|heating|medical) )*emergency"
                r"(?! (?:lights?|exits?|kits?|service|number|contact)\b)",
                r"(?:c'est|j'ai|on a|nous avons|il y a|y a|c'est pour) (?:(?:vraiment|bien|comme|vraie|grosse|une|de la) )*une? "
                r"(?:(?:grosse|vraie|grande) )*urgence(?! (?:pas|mineure)\b)",
            ]
        ),
    ),
)
_NO_HEAT = _any(
    [
        r"(?:no|without|lost|lost our|lost my|don'?t have|haven'?t had|have no) (?:any |our |the |my )?heat(?:ing)?",
        r"heat(?:ing)?(?: is| has| went|'s)?(?: been)? (?:out|off|gone|dead|down)",
        r"(?:furnace|heating|boiler|heat pump|heater)(?: [\w']+){0,3} (?:died|dead|stopped|quit|broke|broken|out|"
        r"isn'?t working|not working|doesn'?t work|won'?t (?:start|turn on|come on)|down)",
        r"(?:pas|plus|pus|aucun|sans|perdu)(?: (?:de|le|mon|d'|du|eu))* chauffage",
        r"(?:fournaise|chauffage|chaudiere|thermopompe|plinthes?)(?: [\w']+){0,3} "
        r"(?:marche(?:nt)? (?:pas|plus)|fonctionne(?:nt)? (?:pas|plus)|lachee?|brisee?|arretee?|en panne|morte?|part (?:pas|plus)|chauffe (?:pas|plus))",
        r"(?:on|nous|je|i|we|it)(?:'?s| is|'?re| are)? (?:gele|gelons|freezing)(?: [\w']+){0,3} (?:dans la maison|en dedans|in here|inside|in the house)",
    ]
)
_DANGEROUS_COLD = _any(
    [
        r"freezing|frozen|below zero|minus (?:\d+|ten|fifteen|twenty|thirty|forty)|(?:twenty|thirty|ten|\d+) below",
        r"newborn|babies|baby|infant|elderly|(?:\d+ )year old|(?:my |our )?(?:grandmother|grandfather)",
        r"bebes?|nouveau nee?|personnes? agees?|enfants?|grand (?:mere|pere)",
        r"moins (?:\d+|dix|quinze|vingt|vingt cinq|trente|quarante)|gele|gelent|geler|on gele",
        r"(?:7|8|9)\d (?:ans|years)|(?:my|our) (?:mother|father|mom|dad|parents) (?:is|are) (?:\d+|old|sick)|malade",
        r"\d+ degres? (?:dans|en dedans)|(?:il|y) fait (?:tres |vraiment |super )?fret?te?",
    ]
)

# The danger words are there, the danger is not: denied, long over, supposed, or the
# name of a job the caller wants done. Judged inside one clause, so "I need an
# estimate, there is smoke coming out of the panel" is still smoke.
_NEGATOR = re.compile(
    r"(?:\b(?:no|not|never|without|don'?t|doesn'?t|didn'?t|isn'?t|wasn'?t|aren'?t|haven'?t|hasn'?t|"
    r"pas|jamais|aucune?|sans|plus|ni|nor|rien)\b)"
    r"(?: (?:a|an|any|the|real|really|actually|see|seeing|smell|have|having|had|is|it'?s|its|there|there'?s|"
    r"like|been|of|sign|signs|de|d'|d|du|la|le|les|l'|une?|des|vraiment|vu|eu|senti|d'odeur|it|be|that|this|c'est|y))*\s*$"
)
_NOT_A_DENIAL = _any(
    [
        r"not (?:sure|certain|kidding|joking|good|normal|only|really sure)|(?:don'?t|do not) know(?: if| what)?|no idea|no joke",
        r"pas (?:sure?s?|certaine?|normal|drole|bon|le choix|de farce|juste|une blague)|(?:sais|sait) pas(?: si| quoi)?|aucune idee",
        r"(?:can'?t|cannot|won'?t) \w+",
    ]
)
_PAST = _any(
    [
        r"last (?:year|month|summer|winter|spring|fall|time)|(?:years?|months?) ago|(?:two|three|\d+) years? back",
        r"(?:il y a|y a|ca fait) (?:[\w']+ ){1,3}(?:ans?|mois|annees?)|(?:l'an|l'annee|l'ete|l'hiver|le mois|printemps|automne) (?:passee?|derniere?)",
        r"(?:already|now) (?:off|dry|shut)|(?:deja|maintenant) (?:sec|seche|ferme)|used to|in the past|years before|autrefois|dans le temps|in (?:19|20)\d\d|en (?:19|20)\d\d",
        r"(?:already|all) (?:fixed|repaired|resolved|taken care of|cleaned up)|deja (?:reglee?|reparee?|arrangee?)|(?:is|est) (?:over|finie?|reglee?)",
    ]
)
_NOW = _any([r"now|again|still|currently|today|tonight|maintenant|encore|en ce moment|toujours|presentement|aujourd'hui"])
_SUPPOSED = re.compile(
    r"(?<!know )(?<!sure )(?<!wondering )(?<!tell )(?<!check )(?<!see )\bif\b|\bwhat if\b|\bin case\b|\ben cas d"
    r"|(?<!pas )(?<!demande )(?<!savoir )(?<!voir )(?<!verifier )(?<!sur )\bs(?:i\b|'il\b)"
)
_SERVICE_QUESTION = _any(
    [
        r"do (?:you|you guys) (?:do|handle|offer|fix|repair|deal|work|cover|take|clean|have|install|inspect)",
        r"(?:faites|offrez|reparez|traitez|couvrez|installez|avez) vous|est ce que vous (?:faites|offrez|reparez|prenez|traitez|couvrez|installez|avez)|vous (?:faites|offrez) (?:tu|vous)",
        r"(?:work|working|job|specialize|specialise|company|service|services|entreprise|cours|class|training) (?:in|with|for|on|en|de|pour) ",
    ]
)
_WANTED_JOB = _any(
    [
        r"(?:quote|quotes|estimate|soumission|estime|estimation|prix|price)(?: [\w']+){0,6}",
        r"(?:want|need|like|looking|would like|get|have)(?: [\w']+){0,8} (?:install|installed|installing|replaced?|inspected|inspection|tested|moved|added)",
        r"(?:veux|voudrais|voudrait|aimerais|aimerait|besoin|faire|faudrait)(?: [\w']+){0,6} (?:installer|installation|poser|changer|remplacer|inspecter|inspection|verifier|deplacer|ajouter)",
        r"(?:damage|degats?|dommages?)(?: [\w']+){0,3} (?:repairs?|restoration|cleanup|reparation|restauration)",
        r"(?:prevent|prevention|avoid|protect|eviter|prevenir|proteger)(?: [\w']+){0,5}",
        r"batter(?:y|ies)|piles?|chirp(?:s|ing)?",
    ]
)

_PRICE = _any([r"how much (?:to|for|does|would|is it to)|combien (?:pour|ca coute|coute)|ca coute combien"])

# Words that may mean danger without saying so. They never raise an alarm by
# themselves; they tell the model to think before it answers (agent.py).
_DOUBT = _any(
    [
        r"(?:weird|funny|strange|bad|strong|awful|chemical) (?:smell|odou?r)|smells? (?:weird|funny|strange|bad|awful|off)",
        r"(?:odeur|sent) (?:bizarre|etrange|forte|drole|mauvais|le diable|fort)|drole d'odeur",
        r"(?:alarm|detector)(?: [\w']+){0,3} (?:beep\w*|ring\w*|going|chirp\w*)|(?:alarme|detecteur|avertisseur)(?: [\w']+){0,4} (?:sonne\w*|bip\w*|part)",
        r"(?:hot|warm|melted|melting|burn\w*|scorch\w*) (?:outlet|panel|plug|wire|socket|breaker)|" + _APPLIANCE_EN + r"(?: [\w']+){0,2} (?:hot|warm|buzzing|melted|melting|crackling)",
        _APPLIANCE_FR + r"(?: [\w']+){0,3} (?:chaude?|brulante?|fondue?|gresille|grille|noircie?)",
        r"smoke|fumee|boucane|burn(?:ing|t|ed)?|brulee?|carbon monoxide|monoxyde|gas leaks?|fuite de gaz",
        r"dizzy|headaches?|nausea\w*|etourdie?|mal a la tete|mal au coeur",
        r"(?:won't|doesn't|not|can't) stop|arrete(?:nt)? (?:pas|plus)|hiss\w*|whistl\w*|siffle|(?:gas|gaz) (?:in|dans|line|pipe)",
        r"deborde\w*|overflow\w*|exploded?|explosee?|petee?|fell|collapsed?|not moving|bouge plus|tombee? (?:pis|et)|hot (?:wall|to the touch)|mur(?: [\w']+){0,2} chaud",
        r"danger(?:ous|eux|euse)?|dangerously|scared|peur|emergency|emergencies|urgences?|help me|au secours|a l'aide|call 911|appeler le 911",
        r"sewage|sewer|egouts?|refoule\w*|water (?:damage|coming)|degats? d'eau|leaking (?:badly|fast|a lot)|coule (?:beaucoup|fort)",
    ]
)

# "It can wait." Checked before URGENT: "pas urgent" contains "urgent".
_NOT_URGENT = _any(
    [
        r"(?:not|isn'?t|is not|nothing|no) (?:that |too |really |very |super )?urgent",
        r"no (?:rush|hurry)|not in a (?:rush|hurry)|whenever (?:you can|is convenient)",
        r"(?:it )?can wait",
        r"(?:pas|rien de|rien d'|aucunement) (?:tres |vraiment |si |trop |super )?(?:urgent|pressee?|presse)",
        r"(?:il n'y a |y a )?pas (?:d'urgence|de presse|le feu)",
        r"(?:ca|cela) (?:peut|pourrait) attendre",
        r"quand vous (?:pouvez|aurez le temps)",
    ]
)

# "Not an emergency" / "pas une urgence": no danger, and on its own it means it can wait.
# Taken out before the other checks so the word "emergency"/"urgence" in it counts for
# nothing; another cue in the same sentence ("...but I need someone today") still does.
_DENIAL = _any(
    [
        r"(?:not|isn'?t|is not|no) (?:an |a real )?emergency",
        r"(?:pas|rien de|aucune?) (?:une |d'|de )?(?:vraie )?urgence",
        r"(?:il n'y a |y a )?pas d'urgence",
    ]
)

# Needs someone soon, said directly or with a hedge.
_URGENT = _any(
    [
        # "urgent", with any hedge: sort of, kind of, somewhat, a bit, quite, quand meme...
        r"urgent|urgente|urgently|urgence|urgency",
        r"asap|a s a p|as soon as (?:possible|you can)|right away|immediately|straight away",
        r"(?:need|needs|want) (?:someone|somebody|a (?:plumber|technician|tech|electrician)|it fixed|this fixed|help) "
        r"(?:quickly|fast|soon|today|now|right now|this week|tonight|asap)",
        r"(?:today|tonight) if (?:possible|you can)|same day|can'?t wait|cannot wait|it'?s (?:pretty )?pressing",
        r"le plus (?:vite|tot|rapidement) possible|au plus vite|des que possible|aussitot que possible",
        # "rapidement" only about the visit or the work, never "parlez moins rapidement".
        r"(?:besoin|venir|passer|quelqu'un|intervenir|reparer|regler|faire|envoyer|technicien)"
        r"(?: [a-z']+){0,6} (?:rapidement|vite)",
        r"au plus sacrant|(?:je suis|on est|c'est|ca) (?:un peu |assez |quand meme )?press(?:e|ee|ant)|ca presse",
        r"aujourd'hui meme|des aujourd'hui|(?:quelqu'un|technicien) (?:aujourd'hui|ce soir)",
        # Damage going on that a caller seldom calls urgent out loud.
        r"(?:sewer|sewage|drain|egouts?)(?: [\w']+){0,3} (?:back(?:s|ed|ing)? up|backup|overflow\w*|refoule\w*|deborde\w*|remonte\w*)",
        r"(?:roof|ceiling) (?:is |'s |keeps )?(?:leaking|dripping)|(?:toit|plafond)(?: qui)? (?:coule|degoutte)",
        r"degats? d'eau (?!(?:reparation|restauration))(?:dans|au|a|en|chez|majeur|important)",
    ]
)


@dataclass(frozen=True)
class Heard:
    level: str
    reason: str
    # What the danger is (GAS, FIRE...), for an emergency described in the caller's words.
    kind: str | None = None


# A comma, a full stop, or a word that turns the sentence ("but", "mais") ends a clause.
_CLAUSES = re.compile(r"[.,;:!?…\n]+|\s[-–—]\s|\b(?:but|mais|sauf que|except that|because|parce que|car)\b", re.I)


def _danger(clause: str) -> str | None:
    """The kind of danger one normalized clause says is happening, or None."""
    if _SERVICE_QUESTION.search(clause) or _WANTED_JOB.search(clause):
        return None
    if _PAST.search(clause) and not _NOW.search(clause):
        return None
    if _PRICE.search(clause):
        return None
    for kind, pattern in _DANGERS:
        for match in pattern.finditer(clause):
            before = clause[: match.start()]
            if _SUPPOSED.search(before):
                continue
            if _NEGATOR.search(_NOT_A_DENIAL.sub("~", before)):
                continue
            return kind
    return None


def danger_kind(text: str | None) -> str | None:
    """What danger the caller says is happening now, if any."""
    if not text or not text.strip():
        return None
    for clause in _CLAUSES.split(text):
        clause = _DENIAL.sub(" ", _normalize(clause))
        kind = _danger(clause) if clause else None
        if kind is not None:
            return kind
    # No heat is an emergency only with dangerous cold, often said in the next clause.
    whole = _normalize(text)
    if (
        _NO_HEAT.search(whole)
        and _DANGEROUS_COLD.search(whole)
        and not _WANTED_JOB.search(whole)
        and not (_PAST.search(whole) and not _NOW.search(whole))
    ):
        return COLD
    return None


_OVER = _any(
    [
        r"false alarm|fausse alarme|fausse alerte",
        r"(?:it|water|leak|flow|flooding)(?: has| is|'?s)? (?:now |just |finally )?(?:stopped|under control|shut off|turned off)",
        r"(?:i|we|he|she|they)(?:'ve| have| just|'ve just)? (?:shut|turned|closed)(?: [\w']+){0,4}(?: off)?",
        r"(?:c'est|s'est|est|a) (?:arretee?|sous controle|fermee?)|(?:ca|l'eau|elle) (?:arrete|coule plus|coule pas)|"
        r"(?:j'ai|on a) (?:ferme|coupe|arrete)",
    ]
)
_NOT_OVER = _any([r"can'?t|cannot|couldn'?t|won'?t|still|pas capable|capable pas|peux pas|encore|toujours"])


def danger_over(text: str | None) -> bool:
    """The caller says it stopped ("I shut the water off", "l'eau est fermée")."""
    words = _normalize(text or "")
    return bool(_OVER.search(words)) and not _NOT_OVER.search(words)


def possible_danger(text: str | None) -> bool:
    """The caller's words may describe a danger: said outright, or only hinted at.

    Used to make the model think before it answers. Being wrong costs half a second;
    it never starts a transfer or changes the call's level.
    """
    if not text or not text.strip():
        return False
    return danger_kind(text) is not None or bool(_DOUBT.search(_normalize(text)))


def classify(text: str | None) -> Heard | None:
    """The level one caller sentence states, with the words that state it, or None."""
    if not text or not text.strip():
        return None
    normalized = _normalize(text)
    reason = re.sub(r"\s+", " ", text.strip())[:200]
    denied = bool(_DENIAL.search(normalized))
    rest = _DENIAL.sub(" ", normalized)
    kind = danger_kind(text)
    if kind is not None:
        return Heard(EMERGENCY, reason, kind)
    if _NOT_URGENT.search(rest):
        return Heard(NOT_URGENT, reason)
    if _URGENT.search(rest) or _NO_HEAT.search(rest):
        return Heard(URGENT, reason)
    if denied:
        return Heard(NOT_URGENT, reason)
    return None


class CallUrgency:
    """The call's urgency, kept for the whole conversation."""

    def __init__(self) -> None:
        self.level: str | None = None
        self.reason: str | None = None
        # The danger the caller described. A threat to life outranks one to the home.
        self.kind: str | None = None

    def hear(self, text: str | None) -> bool:
        """One finished caller turn. True if the level or its reason changed."""
        heard = classify(text)
        if heard is None:
            return False
        if heard.kind is not None and (self.kind is None or self.kind not in LIFE_KINDS):
            self.kind = heard.kind
        return self.set(heard.level, heard.reason)

    def set(self, level: str | None, reason: str | None = None) -> bool:
        """A level stated by the caller (or recorded by the model from their words)."""
        if level not in _RANK or level is None:
            return False
        reason = (reason or "").strip()[:200] or None
        if level == self.level:
            # Same level again: keep the first words that justified it.
            if reason and not self.reason:
                self.reason = reason
                return True
            return False
        if self.level == EMERGENCY:
            return False  # danger is never talked down
        if level == NOT_URGENT or _RANK[level] > _RANK[self.level]:
            # A later explicit statement wins ("finalement ce n'est pas urgent"),
            # except that it never replaces an emergency (above).
            self.level, self.reason = level, reason
            return True
        return False

    def describe(self) -> str | None:
        """For the model's memo of what is on file."""
        if self.level is None:
            return None
        label = {EMERGENCY: "EMERGENCY", URGENT: "urgent", NOT_URGENT: "not urgent"}[self.level]
        return f'urgency: {label} (caller said: "{self.reason}")' if self.reason else f"urgency: {label}"
