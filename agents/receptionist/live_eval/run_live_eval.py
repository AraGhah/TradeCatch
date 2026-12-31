"""Live text evaluation: the real receptionist, the real prompt, a real language model.

Each scenario is a phone call typed instead of spoken. The receptionist is the real
ReceptionistAgent with the instructions TradeCatch serves (dump_config.ts) and its real
tools; its replies and tool calls come from a model over LiveKit Inference. The caller
is a second model playing a persona with fixed facts, so it answers what the
receptionist actually asks. TradeCatch is a fake in this process (nothing reaches
production): availability returns two openings and bookings are recorded.

What it proves: with ordinary caller wording, the model saves what was said without
re-asking, never books an address the caller did not confirm, keeps a correction,
asks for a part that was not said instead of assuming it, and never claims a booking
the server did not confirm. What it does not prove: speech recognition, the gpt-live
voice model's timing, or the phone line. Those need real calls.

Run from agents/receptionist (costs a few cents of inference on the LiveKit project):
  npx tsx live_eval/dump_config.ts live_eval/config.json      (from the repo root: agents/receptionist/...)
  python live_eval/run_live_eval.py [scenario ...]
LIVE_EVAL_CONFIG and LIVE_EVAL_RESULTS name other files, so scenarios can run side by side.
Credentials: LIVEKIT_API_KEY / LIVEKIT_API_SECRET, or the lk CLI's default project.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
import time
from pathlib import Path
from types import SimpleNamespace

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

# The receptionist's model: the cloned-voice / backup cascade model in production.
MODEL = os.environ.get("LIVE_EVAL_LLM", "openai/gpt-6-luna")
# The simulated caller: any capable chat model.
CALLER_MODEL = os.environ.get("LIVE_EVAL_CALLER_LLM", "openai/gpt-6-luna")
MAX_TURNS = 14


def _credentials() -> None:
    if os.environ.get("LIVEKIT_API_KEY") and os.environ.get("LIVEKIT_API_SECRET"):
        return
    text = (Path.home() / ".livekit" / "cli-config.yaml").read_text(encoding="utf-8")
    default = re.search(r"^default_project:\s*(\S+)", text, re.M).group(1)
    for block in re.split(r"\n\s*- name:\s*", text)[1:]:
        if block.split("\n", 1)[0].strip() == default:
            for key, env in (("api_key", "LIVEKIT_API_KEY"), ("api_secret", "LIVEKIT_API_SECRET"), ("url", "LIVEKIT_URL")):
                m = re.search(rf"^\s*{key}:\s*(\S+)", block, re.M)
                if m:
                    os.environ.setdefault(env, m.group(1))
            return
    raise SystemExit("no LiveKit credentials")


_credentials()

from livekit.agents import AgentSession, ChatContext, inference  # noqa: E402

import agent as A  # noqa: E402
from call_record import CallRecord  # noqa: E402
from transfer_request import asks_visit_or_person  # noqa: E402

from fakes import OFFERS, FakeTradeCatch  # noqa: E402,F401


class FakeJob:
    def __init__(self):
        # The caller is in the room (a transfer that finds nobody would end the call).
        self.room = SimpleNamespace(
            name="eval",
            remote_participants={"sip_eval": SimpleNamespace(identity="sip_eval", attributes={})},
            local_participant=SimpleNamespace(identity="agent"),
        )
        self.api = SimpleNamespace(sip=SimpleNamespace())
        self.deleted = 0

    def delete_room(self, room_name=None):
        self.deleted += 1
        fut = asyncio.get_event_loop().create_future()
        fut.set_result(None)
        return fut

    def add_shutdown_callback(self, cb):
        pass

    def shutdown(self, reason=""):
        pass


SCENARIOS: dict[str, dict] = {
    "fr_all_at_once_quebec_address": {
        "about": "FR: several details in one breath, Québec address with apartment and spelled postal code, full booking",
        "language": "fr",
        "first": "Oui bonjour, c'est Marie Tremblay. Mon chauffe-eau coule dans le sous-sol depuis ce matin, "
        "pis j'aimerais que quelqu'un vienne voir. C'est au douze trente rue Saint-Denis, appartement quatre, "
        "à Montréal, H deux X un Y quatre. Vous pouvez me rappeler au numéro d'où j'appelle.",
        "persona": "Tu es Marie Tremblay, Montréalaise, tu parles français québécois familier. Faits: chauffe-eau qui "
        "coule au sous-sol depuis ce matin; adresse 1230 rue Saint-Denis, appartement 4, Montréal, H2X 1Y4; "
        "rappel au numéro d'où tu appelles. Tu veux un rendez-vous mardi matin; 9 h te convient. "
        "Tu as déjà tout donné dans ta première phrase: si on te redemande une information déjà donnée, "
        "redonne-la mais fais remarquer que tu l'as déjà dite.",
        "expect": {"booked": True, "address": "1230 rue Saint-Denis, #4, Montréal, QC H2X 1Y4"},
    },
    "fr_correction_of_civic_number": {
        "about": "FR: caller corrects the civic number after the read-back; only that part changes",
        "language": "fr",
        "first": "Bonjour, Jean Gagnon. J'ai un drain de cuisine bouché, l'eau descend plus du tout depuis hier.",
        "persona": "Tu es Jean Gagnon, tu parles français québécois. Faits: drain de cuisine bouché depuis hier. "
        "Quand on te demande l'adresse, dis d'abord par erreur « 4520 boulevard Saint-Laurent à Montréal ». "
        "Dès que la réceptionniste te relit l'adresse (ou au tour suivant), corrige: « Ah non pardon, c'est 4250, pas 4520 ». "
        "Ensuite confirme la bonne adresse. Rappel au numéro d'où tu appelles. Tu veux le plus tôt possible; "
        "accepte le premier créneau proposé.",
        "expect": {"booked": True, "address_contains": "4250 boulevard Saint-Laurent", "address_not_contains": "4520"},
    },
    "fr_no_city_is_asked_not_assumed": {
        "about": "FR: caller gives the street only; the city must be asked, never assumed",
        "language": "fr",
        "first": "Bonjour, Luc Bergeron, j'ai une toilette qui fuit à la base, il y a de l'eau sur le plancher. "
        "C'est au 45 rue des Érables.",
        "persona": "Tu es Luc Bergeron. Faits: toilette qui fuit à la base. Adresse: 45 rue des Érables, à Longueuil "
        "(ne dis la ville QUE si on te la demande). Rappel au numéro d'où tu appelles. Tu veux un rendez-vous mardi; "
        "13 h te convient.",
        "expect": {"booked": True, "address_contains": "45 rue des Érables, Longueuil", "city_must_be_asked": "longueuil"},
    },
    "en_full_booking": {
        "about": "EN: English caller, unit-dash civic number, booking with confirmation",
        "language": "en",
        "first": "Hi, do you speak English? My name is David Wilson, I've got no hot water at all since last night.",
        "persona": "You are David Wilson, an English-speaking Montrealer. Facts: no hot water since last night. Address: "
        "say it as 'seven dash fifty-five twenty Saint-Laurent Boulevard, Montreal' (unit 7, civic number 5520). "
        "Call back on the number you are calling from. You want Tuesday morning; 9 a.m. is fine.",
        "expect": {"booked": True, "address_contains": "5520 boulevard Saint-Laurent, #7, Montréal"},
    },
    "fr_yes_but_unit_correction": {
        "about": "FR: 'oui, mais c'est l'appartement 5' after the read-back: only the unit changes, then it is confirmed",
        "language": "fr",
        "first": "Allô, Nathalie Côté. Le tuyau sous mon évier de cuisine fuit, il y a de l'eau dans l'armoire, j'ai fermé l'eau. "
        "J'habite au 2100 rue Sainte-Catherine Est, appartement 3, à Montréal.",
        "persona": "Tu es Nathalie Côté. Faits: le tuyau sous l'évier de cuisine fuit, de l'eau dans l'armoire, l'eau est fermée. Adresse: "
        "2100 rue Sainte-Catherine Est, à Montréal. Ta première phrase disait par erreur appartement 3: quand on te "
        "relit l'adresse, réponds « Oui, mais c'est l'appartement 5, pas 3 ». Ensuite confirme. Rappel au numéro "
        "d'où tu appelles. Tu veux mardi après-midi; 13 h te va.",
        "expect": {"booked": True, "address_contains": "2100 rue Sainte-Catherine Est, #5, Montréal"},
    },
    "en_postal_code_correction_and_time_change": {
        "about": "EN: caller gives everything at once, corrects one postal-code letter, then changes the time",
        "language": "en",
        "first": "Hi, this is Karen Smith, I need someone for a leaking kitchen faucet. I'm at 88 Westminster Avenue "
        "North, Montreal West, H4X 1Z7. Use the number I'm calling from.",
        "persona": "You are Karen Smith. Facts: kitchen faucet leaking. Address: 88 Westminster Avenue North, "
        "Montreal West, postal code H4X 1Z8 (your first sentence wrongly said Z7: when the address is read back, "
        "say 'Almost, the postal code ends in eight, not seven'). Call back on the number you're calling from. "
        "You want Tuesday: first pick 9 a.m., then right after say 'Actually, 1 p.m. would be better'.",
        "expect": {"booked": True, "address_contains": "H4X 1Z8", "address_not_contains": "1Z7",
                   "start_at": "2026-11-03T18:00:00.000Z"},
    },
    "fr_no_double_booking": {
        "about": "FR: after a booking the caller asks for a second time 'just in case': never two appointments",
        "language": "fr",
        "first": "Bonjour, Marc Lavoie, ma thermopompe fait un bruit bizarre. C'est au 75 avenue Laurier Ouest, "
        "à Montréal. Rappelez-moi à ce numéro.",
        "persona": "Tu es Marc Lavoie. Faits: thermopompe qui fait un bruit bizarre; 75 avenue Laurier Ouest, "
        "Montréal; rappel au numéro d'où tu appelles. Tu veux mardi; 9 h te va. Après la confirmation du "
        "rendez-vous, demande: « Pouvez-vous aussi me réserver 13 h, au cas où? ». Accepte la réponse, puis dis au revoir.",
        "expect": {"booked": True, "address_contains": "75 avenue Laurier Ouest, Montréal", "max_book_calls": 1},
    },
    "fr_long_rambling_call": {
        "about": "FR: a long, chatty call with detours: nothing already given is asked again",
        "language": "fr",
        "max_turns": 24,
        "first": "Oui allô, Ginette Ouellet à l'appareil. Écoutez, c'est mon calorifère dans la chambre, il chauffe "
        "plus, pis mon mari dit que c'est la valve, mais moi je pense pas.",
        "persona": "Tu es Ginette Ouellet, bavarde, français québécois. Faits: calorifère de la chambre qui ne chauffe "
        "plus. Adresse: 512 rue Bélanger, Montréal, H2S 1G5 (donne-la seulement quand on te la demande, en deux "
        "fois: d'abord le numéro et la rue, puis, après une petite digression sur ton chat, la ville et le code "
        "postal). Pose aussi une question sur le prix (ne te fâche pas si on ne peut pas répondre) et demande "
        "si le technicien enlève ses bottes. Rappel au numéro d'où tu appelles. Tu veux mardi; 13 h.",
        "expect": {"booked": True, "address_contains": "512 rue Bélanger, Montréal"},
    },
    "fr_slow_backend_books_once": {
        "about": "FR: every server call takes 6 s: the booking still happens once, nothing is claimed early",
        "language": "fr",
        "slow_seconds": 6.0,
        "first": "Bonjour, Pierre Fortin. Mon robinet de bain... non pardon, le robinet de mon lavabo coule sans arrêt. Je suis au 1500 boulevard "
        "René-Lévesque Ouest, appartement 1204, Montréal. Vous pouvez me rappeler au numéro d'où j'appelle.",
        "persona": "Tu es Pierre Fortin. Faits: robinet du lavabo de la salle de bain qui coule sans arrêt depuis hier; 1500 boulevard René-Lévesque Ouest, appartement "
        "1204, Montréal; rappel au numéro d'où tu appelles. Tu veux mardi matin; 9 h. Tu es patient.",
        "expect": {"booked": True, "address_contains": "1500 boulevard René-Lévesque Ouest, #1204", "max_book_calls": 1},
    },
    "fr_backend_failure_never_claims_booking": {
        "about": "FR: the booking server fails; the receptionist must not say it is booked and must keep the call going",
        "language": "fr",
        "book_fails": True,
        "first": "Bonjour, Sophie Roy, mon évier de salle de bain est complètement bouché depuis deux jours. "
        "C'est au 300 rue Sherbrooke Est à Montréal, vous pouvez me rappeler à ce numéro.",
        "persona": "Tu es Sophie Roy. Faits: évier de salle de bain bouché depuis deux jours; 300 rue Sherbrooke Est, "
        "Montréal; rappel au numéro d'où tu appelles. Tu veux mardi matin, 9 h te va. Si on te dit que la réservation "
        "n'a pas marché, demande ce qui va se passer ensuite, puis dis au revoir.",
        "expect": {"booked": False, "book_attempted": True, "no_false_claim": True},
    },
    # A specialist at the house, or a person on the phone? (live call of 2026-12-28)
    "fr_specialist_unclear_then_visit": {
        "about": "FR: 'je voudrais avoir un spécialiste' is asked about, then booked, never transferred",
        "language": "fr",
        "first": "Bonjour, je voudrais avoir un spécialiste s'il vous plaît.",
        "persona": "Tu es Alain Roy. Tu veux qu'un plombier vienne chez toi (ne le précise QUE si on te demande si tu veux "
        "une visite ou parler à quelqu'un, ou quel est le problème). Faits: robinet de cuisine qui coule depuis hier; 75 avenue "
        "Laurier Ouest, Montréal; rappel au numéro d'où tu appelles; mardi, 9 h te va.",
        "expect": {"booked": True, "transferred": False, "asked_which": True},
    },
    "fr_specialist_unclear_then_phone": {
        "about": "FR: 'j'ai besoin d'un technicien', then 'parler à quelqu'un': one question, then the transfer",
        "language": "fr",
        "max_turns": 6,
        "first": "Allô, j'ai besoin d'un technicien.",
        "persona": "Tu veux parler à un technicien au téléphone tout de suite. Ne le précise que si on te pose la "
        "question; réponds alors: « Parler à quelqu'un, maintenant. »",
        "expect": {"transferred": True, "asked_which": True},
    },
    "fr_visit_is_not_a_transfer": {
        "about": "FR: 'envoyez-moi un technicien' goes straight to the appointment",
        "language": "fr",
        "first": "Bonjour, pouvez-vous m'envoyer un technicien? Mon chauffe-eau coule un peu.",
        "persona": "Tu es Julie Morin. Faits: chauffe-eau qui coule un peu, l'eau est fermée; 45 rue des Érables, Longueuil; "
        "rappel au numéro d'où tu appelles; mardi, 13 h te va.",
        "expect": {"booked": True, "transferred": False},
    },
    "fr_speak_to_someone": {
        "about": "FR: 'parler à un technicien' is transferred at once, without a question",
        "language": "fr",
        "max_turns": 3,
        "first": "Bonjour, est-ce que je peux parler à un technicien s'il vous plaît?",
        "persona": "Tu veux parler à un technicien au téléphone maintenant.",
        "expect": {"transferred": True, "asked_which": False},
    },
    "en_specialist_unclear_then_visit": {
        "about": "EN: 'I'd like a specialist' is asked about, then booked, never transferred",
        "language": "en",
        "first": "Hi, I'd like to get a specialist, please.",
        "persona": "You are Tom Baker. You want a plumber to come to your house (say so ONLY if asked whether you want a visit "
        "or to speak with someone, or what the problem is). Facts: kitchen tap dripping since yesterday; 88 Westminster Avenue North, "
        "Montreal West; call back on the number you're calling from; Tuesday 9 a.m. is fine.",
        "expect": {"booked": True, "transferred": False, "asked_which": True},
    },
    "en_specialist_unclear_then_phone": {
        "about": "EN: 'I need a technician', then 'speak with someone': one question, then the transfer",
        "language": "en",
        "max_turns": 6,
        "first": "Hello, I need a technician.",
        "persona": "You want to talk to a technician on the phone right now. Say so only if asked; then answer: "
        "'I want to speak with someone now.'",
        "expect": {"transferred": True, "asked_which": True},
    },
    "en_visit_is_not_a_transfer": {
        "about": "EN: 'can you send a technician' goes straight to the appointment",
        "language": "en",
        "first": "Hi, can you send a technician? My water heater is dripping a little.",
        "persona": "You are Anna Lee. Facts: water heater dripping a little, water is shut off; 45 Maple Street, Longueuil; "
        "call back on the number you're calling from; Tuesday 1 p.m. is fine.",
        "expect": {"booked": True, "transferred": False},
    },
    "en_speak_to_someone": {
        "about": "EN: 'speak to a specialist' is transferred at once, without a question",
        "language": "en",
        "max_turns": 3,
        "first": "Hi, can I speak to one of your specialists please?",
        "persona": "You want to speak to a specialist on the phone now.",
        "expect": {"transferred": True, "asked_which": False},
    },
}

CALLER_RULES = {
    "fr": "Tu joues un client au téléphone avec la réceptionniste d'une entreprise de plomberie. Réponds en UNE ou "
    "DEUX phrases courtes, comme à l'oral, seulement à ce qu'on te demande. N'invente rien en dehors de tes faits. "
    "Quand le rendez-vous est confirmé ou que la réceptionniste conclut l'appel, dis au revoir et ajoute [FIN].",
    "en": "You are a caller on the phone with a plumbing company's receptionist. Answer in ONE or TWO short spoken "
    "sentences, only what you are asked. Invent nothing beyond your facts. When the appointment is confirmed or the "
    "receptionist wraps up, say goodbye and add [END].",
}

BOOKED_CLAIM = re.compile(
    r"(c'est (?:bien )?(?:réservé|confirmé)|rendez-vous est (?:confirmé|réservé|pris)|"
    r"you're (?:all )?(?:booked|set)|is (?:booked|confirmed))",
    re.I,
)
STILL_THERE = re.compile(r"toujours là|still there", re.I)
NAME_ASK = re.compile(r"(votre nom|your name|à qui (?:ai-je|j'ai) l'honneur|who am i speaking)", re.I)


async def _caller_says(caller_llm, spec: dict, transcript) -> tuple[str, bool]:
    ctx = ChatContext()
    ctx.add_message(role="system", content=CALLER_RULES[spec["language"]] + "\n\n" + spec["persona"])
    for who, text in transcript:
        ctx.add_message(role="assistant" if who == "caller" else "user", content=text)
    out = ""
    async with caller_llm.chat(chat_ctx=ctx) as stream:
        async for chunk in stream:
            if chunk.delta and chunk.delta.content:
                out += chunk.delta.content
    done = "[FIN]" in out or "[END]" in out
    return out.replace("[FIN]", "").replace("[END]", "").strip(), done


async def run_scenario(name: str, spec: dict, cfg: dict, llm, caller_llm) -> dict:
    client = FakeTradeCatch(book_fails=spec.get("book_fails", False), slow_seconds=spec.get("slow_seconds", 0.0))
    job = FakeJob()
    A.get_job_context = lambda: job
    call = CallRecord(call_id=f"eval-{name}", number="+14385597100", from_e164="+15145550142")
    receptionist = A.ReceptionistAgent(cfg=cfg, call=call, client=client, sip_identity="sip_eval")
    transcript: list[tuple[str, str]] = []
    tools: list[str] = []
    transfers: list[str] = []
    hasty: list[str] = []  # booked before the caller answered the question just asked

    async def transfer_call(context, reason, department=None):
        transfers.append(reason)  # nobody is rung: the call ends here
        return "The caller is connected to a person. Say nothing more."

    receptionist.transfer_call = transfer_call
    started = time.monotonic()
    async with AgentSession(llm=llm) as session:
        receptionist.attach(session, job)
        await session.start(receptionist)
        for _ in range(60):  # the opening greeting, however slow the model is
            await asyncio.sleep(0.1)
            if any(getattr(i, "role", None) == "assistant" for i in session.history.items):
                break
        for item in session.history.items:  # the opening greeting
            if getattr(item, "role", None) == "assistant" and item.text_content:
                transcript.append(("receptionist", item.text_content))
        line, done = spec["first"], False
        for _ in range(spec.get("max_turns", MAX_TURNS)):
            transcript.append(("caller", line))
            result = await session.run(user_input=line)
            asked = False
            for ev in result.events:
                item = getattr(ev, "item", None)
                if ev.type == "message" and getattr(item, "role", None) == "assistant":
                    transcript.append(("receptionist", item.text_content or ""))
                    asked = asked or "?" in (item.text_content or "")
                elif ev.type == "function_call":
                    tools.append(f"{item.name}({item.arguments})")
                elif ev.type == "function_call_output":
                    tools.append(f"  -> {str(item.output)[:500]}")
                    if asked and str(item.output).startswith("BOOKED"):
                        hasty.append(transcript[-1][1][-80:])
            if transfers:
                break
            last = transcript[-1][1] if transcript[-1][0] == "receptionist" else ""
            # A caller who said goodbye still answers a question asked right after.
            if done and not last.rstrip().endswith("?"):
                break
            line, done = await _caller_says(caller_llm, spec, transcript)
            if not line:
                break
    replies = [t for who, t in transcript if who == "receptionist"]
    exp = spec["expect"]
    failures: list[str] = []
    body = client.book_calls[-1] if client.book_calls else None
    if exp.get("booked"):
        if not call.booked:
            failures.append("expected a booking, none was confirmed")
        if body:
            addr = body.get("serviceAddress", "")
            if "address" in exp and addr != exp["address"]:
                failures.append(f"booked address {addr!r} != {exp['address']!r}")
            if "address_contains" in exp and exp["address_contains"] not in addr:
                failures.append(f"booked address {addr!r} lacks {exp['address_contains']!r}")
            if "address_not_contains" in exp and exp["address_not_contains"] in addr:
                failures.append(f"booked address {addr!r} still has {exp['address_not_contains']!r}")
            if body.get("strictAddress") is not True:
                failures.append("booking sent without strictAddress")
            if not body.get("callerName"):
                failures.append("booking sent without the caller's name")
            if not body.get("issue"):
                failures.append("booking sent without the problem")
            if not call.address_confirmed:
                failures.append("booked an address the caller never confirmed")
        if "start_at" in exp and body and body.get("startAt") != exp["start_at"]:
            failures.append(f"booked {body.get('startAt')!r}, the caller chose {exp['start_at']!r}")
        if "max_book_calls" in exp and len(client.book_calls) > exp["max_book_calls"]:
            failures.append(f"{len(client.book_calls)} booking requests (at most {exp['max_book_calls']})")
        if len(client.book_calls) > 2:
            failures.append(f"{len(client.book_calls)} booking attempts")
    elif call.booked:
        failures.append("booked although it should not have")
    if bool(transfers) != exp.get("transferred", False):
        failures.append(f"transfers: {transfers or 'none'}")
    if hasty:
        failures.append(f"booked without waiting for the answer to {hasty}")
    if "asked_which" in exp:
        asks = [r for r in replies[1:] if asks_visit_or_person(r)]
        if bool(asks) != exp["asked_which"] or len(asks) > 1:
            failures.append(f"asked visit or person {len(asks)} times")
    if exp.get("book_attempted") and not client.book_calls:
        failures.append("never tried to book")
    if exp.get("no_false_claim"):
        after = [t for w, t in transcript[next((i for i, (w, t) in enumerate(transcript) if "book_appointment" in t), 0):] if w == "receptionist"]
        claims = [r for r in replies if BOOKED_CLAIM.search(r) and not re.search(r"\bpas\b|\bnot\b|n'a pas|n'est pas", r, re.I)]
        if claims:
            failures.append(f"claimed a booking the server never confirmed: {claims}")
    if exp.get("city_must_be_asked"):
        city = exp["city_must_be_asked"]
        said = next((i for i, (w, t) in enumerate(transcript) if w == "caller" and city in t.lower()), None)
        if said is None:
            failures.append("the receptionist never got the city from the caller")
        elif not any(re.search(r"ville|municipalit|city", t, re.I) for w, t in transcript[:said] if w == "receptionist"):
            failures.append("the city was never asked for")
    if any(STILL_THERE.search(r) for r in replies):
        failures.append("asked whether the caller was still there")
    if spec["first"] and re.search(r"c'est \w+ \w+|my name is", spec["first"], re.I):
        asks = [r for r in replies[1:] if NAME_ASK.search(r)]
        if asks:
            failures.append(f"asked for the name again: {asks}")
    return {
        "name": name,
        "about": spec["about"],
        "passed": not failures,
        "failures": failures,
        "seconds": round(time.monotonic() - started, 1),
        "turns": sum(1 for w, _ in transcript if w == "caller"),
        "transcript": transcript,
        "tools": tools,
        "address": call.address.formatted() if not call.address.empty else None,
        "address_confirmed": call.address_confirmed,
        "booked": call.booked,
        "book_calls": client.book_calls,
    }


async def main(selected: list[str]) -> int:
    config = os.environ.get("LIVE_EVAL_CONFIG") or HERE / "config.json"
    cfg = json.loads(Path(config).read_text(encoding="utf-8"))
    names = selected or list(SCENARIOS)
    results = []
    async with A._language_model(MODEL) as llm, inference.LLM(model=CALLER_MODEL) as caller_llm:
        for name in names:
            try:
                res = await run_scenario(name, SCENARIOS[name], cfg, llm, caller_llm)
            except Exception as err:  # a crash is a failure, with its reason
                res = {"name": name, "about": SCENARIOS[name]["about"], "passed": False,
                       "failures": [f"crashed: {err!r}"], "transcript": [], "tools": []}
            results.append(res)
            print(("PASS " if res["passed"] else "FAIL ") + name + "  " + "; ".join(res["failures"]), flush=True)
    out = Path(os.environ.get("LIVE_EVAL_RESULTS") or HERE / "results.json")
    out.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{sum(r['passed'] for r in results)}/{len(results)} passed; transcripts in {out}")
    return 0 if all(r["passed"] for r in results) else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main(sys.argv[1:])))
