# Quebec French and North American English

## Language

Choose once, keep it. A switch needs a clear request or full sentences in the other
language (`language.py`); an accent, a borrowed word or a name is not enough. Drift is
detected and corrected (`_check_reply_language`).

Known weakness: on the first seconds of a phone call the listener can label French as
another language (a logged call heard "pt" then "de"), and the agent asks
"French or English?" once. Measure on real calls before changing thresholds.

## French

Quebec wording and sounds, never European formality, never an English voice reading
French. Everyday forms: « C'est beau », « Pas de problème », « Je regarde ça »,
« Un instant », « Prenez votre temps ».

Check by ear: Saint-Hubert, Saint-Laurent, René-Lévesque, Pie-IX, Côte-des-Neiges,
Papineau, Longueuil, Repentigny, Boucherville, Trois-Rivières, Châteauguay, Brossard,
Terrebonne, Gatineau, Tremblay, Gagnon, Bouchard, Côté, Pelletier, Nguyen.

## English

Natural North American English. French names are still said the local way.

## Numbers

| Item | Spoken |
|---|---|
| Phone | three, three, four, with small pauses |
| Postal code H2X 1Y4 | « H, deux, X... un, Y, quatre » / "H 2 X, 1 Y 4" |
| Civic number 4250 | « quarante-deux cinquante » is accepted from callers; read back clearly |
| Time | « neuf heures et demie » / "half past nine" |
| Date | « mardi le trois novembre » / "Tuesday, November third" |

## Callers' numbers

Heard forms such as « douze trente » transcribed "12 trente" are parsed in `address.py`.
Spelled French letters are unreliable on phone audio: ask for a spelling at most once.

## Tools

- Read-back text is built in `Address.readback` (full) and `Address.readback_of` (one part).
- ElevenLabs path: pronunciation is pinned to the call's language (`voice.py`), STT
  keyterms with `AGENT_STT_KEYTERMS`. Long keyterm lists break the connection; the cap is
  deliberate.
- gpt-live has no pronunciation dictionary: instructions only.
