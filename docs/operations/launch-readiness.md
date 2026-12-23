# Launch readiness

`/admin/launch` shows what has actually been proven about the server you are
looking at. Code: `src/product/launch/readiness.ts` (rules) and
`src/product/launch/evidence.ts` (read-only collection).

## What each state means

| State                | Meaning                                                            |
| -------------------- | ------------------------------------------------------------------ |
| Not configured       | A required setting is missing                                      |
| Configured           | Settings are present, nothing has been tested recently             |
| Connected            | The service answered                                               |
| Operational          | It works, but production is not proven                             |
| Production verified  | Proven on the live deployment. The only state that counts as ready |
| Pending verification | Deferred on purpose, credentials present                           |
| Needs attention      | Works, with a risk to fix                                          |
| Failed               | Broken or unsafe                                                   |

"Overall" is ready only when every component is production verified. Pilot
activation looks only at authentication, database, phone, receptionist model
and security.

## Where the evidence comes from

| Component                  | Evidence                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------- |
| Database                   | A query, the required migrations, the monitor's write test, and the database label |
| Authentication             | Secret strength, plus a signed session accepted and a tampered one refused         |
| Phone                      | Latest Twilio check, and a call the LiveKit agent completed in the last 14 days    |
| Website, monitoring        | The monitor's own records, at most 10 minutes old                                  |
| Security                   | `production-safety.ts` and `security-warnings.ts`                                  |
| Stripe, receptionist model | Latest provider check, plus `LAUNCH_STRIPE_VERIFIED=1` / `LAUNCH_AI_VERIFIED=1`    |

Stripe and the receptionist model are deferred by default. To end a deferral,
set `LAUNCH_DEFERRED_COMPONENTS` to the names still deferred (`stripe`, `ai`),
or to an empty value for none.

A local server started with production settings is not production. It says so
and never shows production components as ready. Check production at
<https://tradecatch.ca/admin/launch>.

## Label a database

The label is one row in `mc_ops_meta`. It tells a production database from a
staging one, and it stops the demo reset from ever emptying production.

```bash
node scripts/mark-database-environment.js                    # show the label
node scripts/mark-database-environment.js production --yes   # set it once
```

Check `DATABASE_URL` first. An existing different label is never overwritten.

## Production identity

`scripts/release-worker-artifact.mjs` pins the non-secret settings that make the
Worker production (`PRODUCTION_IDENTITY`) on every production release, so
nothing is inherited from the releasing machine's `.env.local`. These values
override the same names in the Cloudflare dashboard. Change them in that file.

## Roll back

1. `npx wrangler rollback --name tradecatch` returns to the previous version,
   including its variables. No schema change is involved.
2. The label can stay: earlier versions ignore it.
