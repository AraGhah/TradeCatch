# Conversation rules

## Flow

- One clear question at a time. Take every detail the caller volunteers; never ask again.
- Let people finish. Follow incomplete sentences, self-corrections and interruptions.
- Short answers. Natural transitions, or none.
- After a tool, an interruption or a pause, continue from the next open item. Never restart.

## Say / avoid

| Use, only when it fits | Avoid |
|---|---|
| « D'accord. » « Parfait. » « Je regarde ça. » « Pas de problème. » « Oui, bien sûr. » | « Je comprends parfaitement. » « Merci pour cette information. » « Absolument, je serais ravie de vous aider. » « Excellente question ! » |
| "Okay." "Sure." "Let me check." "No problem." | "I completely understand." "Thank you for that information." "I'd be absolutely delighted to help." "Great question!" |

Never the same acknowledgement twice in a row; often none at all.

## Memory

Kept in `call_record.py`, restated to the voice model after a reconnect and on long calls
(`phrases.memo_update`, never read aloud): name, callback number, email, address, service,
problem, preferred time, urgency, offered times, booking, appointment changes, transfers.

## Confirmation, once each

| Item | When | After a correction |
|---|---|---|
| Address | read back once when complete | only the changed part |
| Phone number | confirm the caller ID instead of asking | only if corrected |
| Time | once, in the pre-booking summary (name, work, time) | only the new time |
| Booking | announce once, after `BOOKED` | - |

Where repetition used to come from, and where it is now prevented:

- every `record_details` result asked for a read-back -> only when it has not been read
  (`ReceptionistAgent._readback_note`);
- the summary before booking and the wrap-up repeated the confirmed address -> removed;
- tool results quoting saved details were spoken -> results say to say nothing, and the
  backend model has its own rules (`delivery.BACKEND_INSTRUCTIONS`).

## Honesty and safety

Never confirm without a successful result. Never invent prices, times, hours or arrival
estimates. Danger: 911 first. Asked if it is a robot: answer truthfully in one sentence.
