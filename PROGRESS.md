# Progress

| Phase | Status | Evidence |
|---|---|---|
| 1. Foundation | Done | `npm run db:seed` passes the 12.2 checks and is idempotent; Prisma Postgres migrated and seeded |
| 2. Auth | Done | Unauthenticated pages redirect to /login and APIs return 401 (e2e flow 1) |
| 3. Board | Done | Tiles, cycle, ring, day strip, counts, key select, detail panel, toolbar |
| 4. Save | Done | e2e flow 2; unit tests for transaction, null deletes, inspector, SaveEvent, 409 |
| 5. History | Done | Strips, inspectors, % working, keeps failing, copied-weeks notice, delete week |
| 6. Report and export | Done | Export round-trip unit test; e2e flow 4 (ecl = 88%) |
| 7. Sites | Done | e2e flow 5 |
| 8. Mobile and polish | Mostly | e2e flow 6 passes. Lighthouse accessibility audit not run yet |

Tests: `npm test` (23 unit tests) · `npm run test:e2e` (6 flows). Both need the `cabin-test-pg` container running.
