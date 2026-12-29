# Phone setup: dedicated number or existing number

Both plans choose how customers reach them, and both choices are included in the price. Nothing in this feature reads the plan to decide what is allowed.

| Choice | Stored as | Who acts |
|---|---|---|
| Dedicated business number | `tradecatch_number` | TradeCatch assigns a number |
| Existing business number | `carrier_forwarding` | The customer turns on forwarding at their carrier, towards a TradeCatch number |

The answering mode is separate: `ai_answers_all` or `missed_calls_only`.

## Where the data lives

- `tc_phone_setups` (migration `065_phone_setups`): the customer's **request**, draft or submitted, plus the purchase lock.
- `rc_profiles.settings.phoneSettings`: the **live** line, the only thing call routing reads.
- `tc_org_settings`: notification email and language.

A request on a line that does not answer calls yet is written to the live settings at once. A request on a line that does answer calls waits until staff apply it. The previous settings are kept, and staff can restore them.

## Rules the server enforces

- Saving, submitting or refreshing never contacts the phone provider.
- "Answer missed calls only" on a dedicated number is applied to a live line only when the number is known to go through the webhook. On a direct SIP trunk the phone cannot ring first, so the request stays pending. It is never turned into "Answer every call".
- Moving from forwarding to "phone rings first" on the same phone requires the customer to say forwarding is off, otherwise the call would loop.
- Carrier codes are shown only once the line answers calls.
- "Verified" and "Active" come only from an observed test call. "I turned forwarding on" moves the status to "Awaiting test call", nothing more.
- A number held by another business is refused, in the admin console and in `PUT /api/businesses/:id/phone-settings`.
- The number of a line that answers calls cannot be replaced here. No number is ever released here.

## Buying a number

Only a super administrator, by typing `BUY`, or the ops route. Both take the same database lock (`provision_state`: `idle` → `purchasing` → `purchased`). If the provider's answer is unclear, or five minutes pass, the state is `uncertain` and every further purchase is refused until someone has checked the provider account and unlocked it.

## Carrier instructions

`src/product/phone-setup/carriers.ts` holds each carrier's instructions with its official source and the date it was read. A carrier without a readable official code shows a menu path or "ask your provider". Never add a code from another source. Mobile codes are not shown for landlines, office systems or VoIP.

Telus and Koodo codes were read from search extracts of their official pages, because the pages refuse automated reading. Check them by hand before relying on them. Videotron and Fizz pages could not be read, so no code is shown.

## Before production

1. Apply migration `065_phone_setups` (`npm run db:schema`), **before** the release. Without the table, phone settings show an error for this panel only, and number purchases are refused.
2. A purchased number points at `/api/twilio/voice/inbound`, which the routing check reports as "elsewhere". Point it at the receptionist before activating the line. See [AI call routing](ai-call-routing.md).
3. For "phone rings first", move the number from the SIP trunk to the webhook. See the same guide.

## Known limits

- With forwarding, a call that reaches a number on the direct SIP trunk does not say it was forwarded. A test call made straight to the TradeCatch number would therefore also count as verified.
- A later change at the carrier is not detected until the next test call.
