# Call transfer to a person

When a caller asks for a person, in French or in English, the receptionist rings the business's
own numbers and connects them.

**Status: built, switched off.** Live transfer is withheld from every plan until the operator sets
`LAUNCH_ENABLE_CALL_TRANSFER=1` on the server. It then comes with Professional. See "Before switching
it on".

## What happens on a call

1. The caller asks for a person, or there is an emergency. The receptionist says she is connecting
   them, and the caller hears hold music.
2. **With an introduction** (warm, the default): the employee hears who is calling and why, then
   accepts by saying yes or pressing 1. The receptionist then leaves the call.
   **Directly** (cold): the employee's phone rings into the call, with no summary. A voicemail that
   answers counts as picked up.
3. Busy, no answer and, with an introduction, a refusal or voicemail: the next backup number rings.
   If nobody takes the call, the receptionist comes back to the caller and offers a callback.

A caller can trigger at most two rounds of transfers per call.

## Settings (Receptionist, Edit configuration)

| Setting | Stored in `transferSettings` | Default |
| --- | --- | --- |
| How calls are handed over | `mode` | `warm` |
| Primary number | `primaryTransferE164` | none |
| Up to three backup numbers | `secondaryTransferE164`, `additionalTransferE164s` | none |
| When transfers may ring | `transferHours` | `always` |
| Ring time for each number | `timeoutSeconds` | 30 s |
| Time to accept | `confirmSeconds` | 45 s |
| If the transfer fails | `failedAction` | take a message |

The emergency line and the departments are separate. The emergency line rings at any hour.

## Safeguards

- Only numbers saved by that business can ring. The caller and the model can never supply one.
- 911, premium numbers, the business's own TradeCatch number, the caller's number and a phone that
  forwards to TradeCatch are refused or skipped.
- One transfer at a time. A transfer that an employee's phone forwards back is hung up.
- Professional only. TradeCatch sends the voice agent `transferAllowed` with each business's config,
  decided from the plan and `LAUNCH_ENABLE_CALL_TRANSFER` (`applyVoicePlanLimits`). When it is
  `false` the agent refuses every transfer, emergencies included (it tells the caller to call 911 if
  anyone is in danger and takes an urgent callback), and ignores `AGENT_TRANSFER_NUMBERS` for that
  line, even if the owner saved numbers before a downgrade. A config without the field (founder env
  configs, or a web app older than the agent) keeps the previous behaviour. A caller who asks for a
  person on Essential is offered a callback; nothing interrupts that answer.

## What is recorded

Each number rung is one entry in the call record (`CallSession.transfers`): name, result, reason for
a failure, carrier code, seconds to connect and length of the conversation. Call history shows them
with any callback request. The callback also appears in the owner's email and next step.

## Before switching it on

1. Deploy the voice agent first, then the web app (`agents/receptionist/README.md`). Either order is
   safe: a newer agent with an older web app behaves as before (no `transferAllowed`), and an older
   agent ignores the field. Only once both are out is a plan without transfer kept away from the
   `AGENT_TRANSFER_NUMBERS` lines. An older web app ignores the attempts and callback a newer agent
   sends.
2. Make real calls in French and in English for each case: accepted, no answer, voicemail, declined,
   backup number, direct transfer.
3. Read the public copy that turns on with the flag: `src/messages/launch/call-transfer.{en,fr}.json`
   (FAQ, terms of service, emergency disclaimer, receptionist page, one-pager) and the `aWhenTransfer`
   answers in the industry pages. With the flag on, the home page hero also offers a second call to
   watch, "Transfer to your team", marked Professional only (`HERO_SCENARIOS` in
   `src/components/call-demo/scenarios.ts`, recordings `electrical-transfer`). While the flag is off
   the site keeps saying calls are not transferred and the hero shows the service call only.
   The terms are legal text: have them reviewed.
4. Set `LAUNCH_ENABLE_CALL_TRANSFER=1` and redeploy.

Browser check, with the flag on (it covers the settings, the call history and the public copy):

```bash
LAUNCH_ENABLE_CALL_TRANSFER=1 MISSED_CALL_ALLOW_DEMO=1 npx playwright test human-call-transfer
```
