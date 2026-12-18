# Decisions (where plan.md was silent or needed interpretation)

1. **Database:** Prisma Postgres (`DATABASE_URL` in `.env`) instead of SQLite in development, as requested on 2026-12-16. The init migration was generated with `prisma migrate diff`, because Prisma Postgres doesn't allow the shadow database that `migrate dev` needs. The `CHECK ("value" IN (-1,0,1))` constraint was added by hand.
2. **Tests use a throwaway Postgres** (docker container `cabin-test-pg`, port 5544, see `.env.test`). The test setup refuses any URL that doesn't contain `cabin_test`.
3. **Next.js 15** pinned (Next 16 renames `middleware.ts`), with **TypeScript 5** (TS 7 has no JS API for Next).
4. **"Today"** comes from `lib/clock.ts`; `APP_NOW` pins it in tests (e2e uses 2026-12-23, an empty week).
5. **Session:** HS256 JWT (`jose`) in an httpOnly cookie, re-issued by middleware on every request (12 h sliding). The login rate limit is in memory.
6. **`$` in env values:** Next expands `$` even in inherited env vars, so the bcrypt hash is stored with `\$`. `npm run hash-password` prints the escaped line.
7. **Weekend URLs** (`/week/<Sat or Sun>`) redirect to the week that just ended. Other weekdays redirect to their Monday. The API returns 400 for weekends.
8. **409 rule:** `baseUpdatedAt: null` means "the week must not exist yet".
9. **Visit day on save:** an explicit value wins. Otherwise the stored day is kept. Otherwise today's weekday is used, if today is inside the week.
10. **"Clear week draft"** discards unsaved changes and goes back to the last saved state. It doesn't blank the week.
11. **Detail panel** is 260 px wide rather than 200 px, so the 9 rows of label, name and pill fit without wrapping.
12. **Exports include** active cabins plus deactivated cabins that have data in the period (so old reports keep them). On-screen stats use active cabins only.
13. **Mixed status keys in one report** (November includes week 49, which uses the install key): Summary headers show both labels, e.g. "Working / Installed (1)". Faults and Grid labels follow each week's key, and the KEYS block lists every key set used.
14. **Copied-weeks notice** is computed by comparing imported weeks, and is grouped by the source sheet's month. Dismissal is saved in localStorage.
15. **Report "Last 4 weeks"** means the 4 calendar weeks ending with the current week.
16. Added `PATCH /api/sites {order}` for reordering cabins (not in the spec's route list).
17. **Installation key removed** (user request, 2026-12-16; overrides D2 and note 11.8): Working / Not working / Repairs is the only status key. The Board key selector is gone. All weeks, including the 3 imported December weeks, were converted to `working` in the live database, and the seed data matches. The `Week.statusKey` column is kept, always "working", to avoid a schema migration.
