# Cal.com scheduling

Moved here on 2026-12-01 from the Bland AI integration document when Bland was removed; the Cal.com integration itself is unchanged and is used by every receptionist channel.

> **Production defect fixed 2026-12-01.** Until then every Cal.com request passed `redirect: "error"` to `fetch`, which the Cloudflare Workers runtime rejects with a `TypeError` before sending. On the Worker every Cal.com call therefore ended as `network_error` (availability: no times offered; booking: saved as a request). Requests now go through `fetchWithoutRedirect` (`src/lib/no-redirect-fetch.ts`), which still refuses redirects. Re-run the acceptance test below before enrolling a business.

Cal.com API v2 can be a business's real calendar. It is optional, per business, and fail-closed.

## Switching it on for a business (operator)

1. `AUTH_SECRET` must be set: the Cal.com API key is sealed (AES-256-GCM) with a Cal.com-specific key derived from it. It is never returned to a browser, logged or put in a URL.
2. Add the business's organization id to `CALCOM_PILOT_ORG_IDS` (comma-separated). It also needs an active, non-demo account and a plan with appointments (Professional or above) with appointment booking on. These are re-checked on every use: a downgrade, a suspension or removing the id stops Cal.com for that business immediately.
3. In the contractor's Cal.com account, create an API key (`cal_live_…`) and event types for what TradeCatch should book. An event type must **book without host confirmation** and be a plain one-to-one event: confirmation-required, seated, recurring and instant event types are refused when you connect. Set each event type's length to the TradeCatch service's duration (a mismatch is allowed but reported as a warning).
4. As an owner or admin of the business, connect:

   ```http
   PUT /api/businesses/{organizationId}/calendar/calcom
   Content-Type: application/json

   {
     "apiKey": "cal_live_xxxxxxxxxxxxxxxx",
     "defaultEventTypeId": 123456,
     "routes": [
       { "eventTypeId": 123457, "serviceId": "svc_water_heater" },
       { "eventTypeId": 123458, "technicianId": "tech_luc" }
     ],
     "attendeeEmail": "bookings@contractor.example"
   }
   ```

   - The key is checked (`GET /v2/me`), every event type is looked up (`GET /v2/event-types`) and every service and technician id must belong to this business. Nothing is stored unless all checks pass; then the business's calendar mode becomes `calcom`.
   - `routes` pick an event type per service and/or per specialist: service+specialist, then specialist, then service, then the default. Specialist routes need Receptionist Plus (`MULTI_CREW_CALENDARS`); on another plan they are refused.
   - `attendeeEmail` is the contact Cal.com requires when a caller on the phone gave none.
   - Omit `apiKey` on a later `PUT` to change the mapping and keep the stored key. `GET` returns the connection without the key. `DELETE` wipes the key and puts the calendar back to the built-in one; bookings already made stay in Cal.com.
5. OAuth is not implemented. The credential is stored as an API key behind a `credentialKind` field so an OAuth connection can be added later without a schema change.

## Behaviour

| Situation | Result |
|---|---|
| Availability | Cal.com decides which times exist (its own calendars, buffers, working hours), asked in the business's timezone so daylight saving is exact. TradeCatch's own hours, holidays, notice, daily limit and existing appointments are applied on top: a time is offered only if **both** agree. |
| Booking | The appointment is `confirmed` only after Cal.com answers `accepted` for the same start time. |
| Cal.com leaves it pending / at another time / rejects it | Not confirmed. The Cal.com booking is cancelled, a request is recorded for the owner, and the caller is told the team will call back. |
| The time was taken a moment ago | A phone caller is offered other times; elsewhere a request is saved. |
| Cal.com is down or the key is refused | No times are offered (`not_bookable`) and bookings are saved as requests (`calendar_unavailable`). **A simulated appointment is never substituted**: a business in Cal.com mode whose connection cannot be used gets a provider that confirms nothing, not the built-in simulated calendar. |
| Repeated request (same idempotency key) | One booking. |
| Reschedule | Moved through Cal.com, which gives the booking a new uid; TradeCatch stores it. If Cal.com holds the move for the host, TradeCatch keeps the old time and flags the booking for the owner. |
| Cancel | Cancelled in Cal.com first. If Cal.com cannot be reached, the appointment is **not** reported as canceled. A booking already cancelled in Cal.com, or one the contractor moved there, is followed to the live booking. |

## Double-booking and consistency

- Per business, bookings run one at a time, with a short hold on the time, so two callers cannot take the same slot even if Cal.com still shows it.
- A ledger row (`tc_calcom_bookings`) is written **before** every booking request. If the answer is lost (timeout, network error, 5xx, unreadable reply), the row stays `creating`; the booking is never repeated blindly and never confirmed.
- Reconciliation runs every 15 minutes with the existing `/api/scheduling/reconcile` job (already scheduled in `src/lib/cloudflare-scheduler.ts`; manually, a `GET` or `POST` with the ops credentials runs every business, and `POST /api/scheduling/reconcile?organizationId=…` runs just one). For each business it:
  - settles open ledger rows: finds a booking by its metadata (`tcAppointmentId`, `tcOrgId`), adopts it only if the appointment was confirmed locally, cancels it otherwise, and after 5 minutes marks an attempt Cal.com never saw as gone;
  - follows the contractor: a booking cancelled in Cal.com cancels the appointment, a moved one moves it (reminders are rescheduled, the owner is notified);
  - reports, without cancelling, a booking Cal.com no longer knows or one awaiting the host;
  - marks the connection `error` and notifies the owner once when Cal.com refuses the key, and skips the business while Cal.com cannot be reached.
- Cal.com is polled, not pushed: a change made in Cal.com shows in TradeCatch at the next run. Webhooks from Cal.com are not used.

## Acceptance test to run before enrolling a real business

Use a test Cal.com account (not the contractor's), with `CALCOM_PILOT_ORG_IDS` set only to a test organization:

1. `PUT` the connection; confirm `GET` shows `connected` and no key.
2. Call or use the dashboard to see openings; compare them with Cal.com's booking page for the same event type, including a date after a daylight-saving change.
3. Book one; confirm it appears in Cal.com with the customer's name, phone, address in the booking metadata, and as `confirmed` in TradeCatch with a `calcom:` event id.
4. Repeat the same booking request; confirm there is still one booking.
5. Move it from TradeCatch; confirm Cal.com shows the new time and TradeCatch the new event id.
6. Cancel it in Cal.com; run `/api/scheduling/reconcile?organizationId=…`; confirm TradeCatch cancelled it.
7. Create an event type that requires confirmation; confirm `PUT` refuses it.
8. Revoke the API key; confirm bookings turn into requests, no times are offered, and the owner is notified at the next reconcile.

