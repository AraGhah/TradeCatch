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
2. Apply migration `066_forwarding_checks` at the same time. `npm run deploy` applies both by itself; see "Releases" below.
3. New numbers are ordered with their calls already pointed at the receptionist (`/api/webhooks/twilio/voice`), so "phone rings first" works on them. A caller who dials one before the line is activated hears the standard "technical issue" message.
4. A number that was moved to the SIP trunk earlier still cannot ring the phone first. Move it back to the webhook, one at a time and on purpose. See [AI call routing](ai-call-routing.md).

## Automatic forwarding check

TradeCatch calls the customer's business number from its own checking number. If that call comes back on the customer's TradeCatch line, the carrier forwarded it, and the line is marked verified. No customer calls from that number, so a direct call can never pass.

- **Off by default.** Set `FORWARDING_CHECK_FROM_E164` to a Twilio number used for nothing else. Until then nothing is dialed and the button is hidden. Every check is a real, billed call that rings the customer's phone.
- **On request:** an owner, an admin or TradeCatch staff press "Check my forwarding". At most 3 checks an hour and 8 a day per business, one at a time.
- **Every week:** only if the customer turns it on, after a check has passed. Weekdays, 10:00 to 16:00 in the business's time zone. After a failed check it tries once more. After a second failure, the customer and staff (`ADMIN_ALERT_EMAIL`) get one email, and the line is no longer shown as verified.
- The check call is refused on arrival. It creates no call record, no lead and no notification. A line on the SIP trunk needs no agent change: the agent hangs up on the existing `personal_end` policy.
- While the check is on, the manual test call counts only if the carrier says the call was forwarded.

Code: `forwarding-check.ts` (rules), `forwarding-call.ts` (provider), `forwarding-check-store.ts`. Cron: `/api/phone-setup/forwarding-checks/tick`, every 15 minutes.

## Releases

`npm run deploy` updates the database before the new code goes live (`scripts/release-schema.js`). It needs `RELEASE_DATABASE_URL`, and the database must carry the label of the target (`scripts/mark-database-environment.js`). Only new migrations that change no existing row run by themselves. Anything else, or a failure, stops the release. `RELEASE_SKIP_SCHEMA=1` skips the step in an emergency.

## Known limits

- While the automatic check is off, a test call made straight to the TradeCatch number also counts as verified, and a later change at the carrier goes unnoticed.
- The check recognizes its call by caller ID. A carrier that replaces the caller ID when it forwards gives "answered", never a false pass.
- With "answer every call", a pass proves that calls reach TradeCatch, not that the phone stays silent.
