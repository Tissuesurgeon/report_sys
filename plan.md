# Cabin Occupancy Manager: build plan

This is a build plan for Claude Code. It describes a web app that replaces the `Cabins_Occupancy_Report_2026.xlsx` workbook. The app records weekly equipment inspections at 50 border cabins and produces a spreadsheet report. Section 10 holds all the seed data taken from the workbook, so the database can be built and filled without the original file.

Read the whole document before writing code. Where this plan and your own preferences differ, follow the plan. Where it is silent, choose the simplest option and note it in `DECISIONS.md`.

---

## 1. Goals

1. One admin records, each Monday–Friday week, the status of 9 pieces of equipment at each of 50 cabins, using the spreadsheet's keys: **1 = Working, -1 = Not working, 0 = Repairs**. Installation weeks use **1 = Installed, -1 = Not installed, 0 = Yet to be installed** instead.
2. Entry is fast: tap squares on a board of cabin tiles, copy last week's statuses, and save. Each save asks for the inspector's name.
3. The admin reviews history and spots cabins that keep failing.
4. The admin downloads an `.xlsx` report for a month or a range of weeks. It has a Summary sheet, a Faults sheet, and a Grid sheet in the original workbook's layout.
5. The admin manages the cabin register and the equipment list.

### Out of scope (v1)
- Multiple user accounts or roles. There is exactly one admin login.
- Offline mode and native mobile apps. The app is a responsive web app.
- Photo uploads, maps, email notifications.
- Editing the imported Excel file in place. The app only exports new files.

---

## 2. Confirmed product decisions

| # | Decision |
|---|---|
| D1 | The spreadsheet's keys are the system's keys: values stored as integers `1`, `-1`, `0`. "Not set" means no value is stored. |
| D2 | Two status key sets exist: **working** (Working / Not working / Repairs) and **install** (Installed / Not installed / Yet to be installed). Each week chooses one. The default is working. |
| D3 | The recording period is a **Monday–Friday week**. Picking any date selects its whole week. Weekends can't be selected. |
| D4 | **One admin login.** Everything except the sign-in page requires it. |
| D5 | The cabin register has **no "Inspected by" field**. The legacy value "JAAJ" is not imported or used anywhere. |
| D6 | Pressing **Save week** opens a pop-up that asks for the **inspector's name** (required). The name is stored with every cabin changed in that save. |
| D7 | UI is **dark mode only** (see section 6). |
| D8 | The register and the history are seeded from the spreadsheet (section 10). |

### Defaults for questions not yet settled (easy to change later)
- **Month of a week:** a week belongs to the month of its **Monday**. Keep this in one function, `weekMonth(weekStart)`.
- **Inspector name:** free text, 2–60 characters, with suggestions from the 10 most recent distinct names.
- **Register warnings** (shared cabin numbers and serials, missing serials) are shown as warnings only. Data is imported as-is.

---

## 3. Tech stack

| Concern | Choice | Notes |
|---|---|---|
| Framework | **Next.js 15 (App Router) + TypeScript** | Server actions or route handlers for writes |
| Database | **SQLite via Prisma** in development; Postgres-compatible schema | Use `DATABASE_URL`; avoid SQLite-only features |
| Styling | **Tailwind CSS** with the CSS variables in section 6 | No component library needed |
| Fonts | Google Fonts **Barlow Condensed** (500, 700) and **Barlow** (400, 500) via `next/font/google` | |
| Auth | Single admin from env vars: `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` (bcrypt), `SESSION_SECRET` | Signed httpOnly cookie session (`iron-session` or `jose`), 12 h sliding expiry |
| Excel export | **ExcelJS**, generated on the server | Streams the file as a download |
| Validation | **zod** | For every request body |
| Tests | **Vitest** for logic, **Playwright** for key flows | |
| Dates | **date-fns** | All week math in local time, `Africa/Accra` (UTC+0) |

Include a script `npm run hash-password -- <password>` that prints a bcrypt hash for `.env`.

---

## 4. Data model (Prisma)

```prisma
model Command {
  id        String  @id            // slug, e.g. "paga"
  name      String  @unique
  sortOrder Int
  sites     Site[]
}

model Site {
  id         String   @id          // "s01".."s50" for seeded sites; cuid for new ones
  commandId  String
  command    Command  @relation(fields: [commandId], references: [id])
  name       String
  cabinNo    String               // text, keeps leading zeros ("01")
  serialNo   String?              // null when missing
  sortOrder  Int
  active     Boolean  @default(true) // "removed" sites are deactivated, never deleted
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  entries    StatusEntry[]
  visits     SiteVisit[]
}

model EquipmentItem {
  id           String  @id         // "t4d", "ecl", ...
  shortLabel   String              // max 5 chars, shown in tile squares
  name         String
  tilePosition Int                 // 1..9, order in the 3x3 tile; also export row order
  expectedQty  Int?                // TQTY reference from the DEC 26 sheet
  active       Boolean @default(true)
  entries      StatusEntry[]
}

model Week {
  id          String   @id @default(cuid())
  weekStart   DateTime @unique     // Monday 00:00 local
  weekEnd     DateTime             // Friday
  isoYear     Int
  isoWeek     Int
  statusKey   String   @default("working")   // "working" | "install"
  source      String   @default("app")       // "app" | "import"
  sourceDate  DateTime?            // original spreadsheet date for imported weeks
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  entries     StatusEntry[]
  visits      SiteVisit[]
  saves       SaveEvent[]
}

model StatusEntry {
  id        String   @id @default(cuid())
  weekId    String
  siteId    String
  itemId    String
  value     Int                    // -1 | 0 | 1  (enforce in code and with a CHECK in migration)
  updatedAt DateTime @updatedAt
  week      Week          @relation(fields: [weekId], references: [id], onDelete: Cascade)
  site      Site          @relation(fields: [siteId], references: [id])
  item      EquipmentItem @relation(fields: [itemId], references: [id])
  @@unique([weekId, siteId, itemId])
}

model SiteVisit {                  // per cabin per week: who, which day, note
  id            String   @id @default(cuid())
  weekId        String
  siteId        String
  visitDay      Int?               // 1=Mon .. 5=Fri; null when unknown (imported)
  inspectorName String?            // from the save pop-up; null for imported weeks
  note          String?            // max 500 chars
  lastSaveId    String?
  week          Week     @relation(fields: [weekId], references: [id], onDelete: Cascade)
  site          Site     @relation(fields: [siteId], references: [id])
  @@unique([weekId, siteId])
}

model SaveEvent {                  // audit trail, one row per Save
  id            String   @id @default(cuid())
  weekId        String
  inspectorName String
  savedAt       DateTime @default(now())
  cabinsChanged Int
  summary       String             // JSON: {set1, setMinus1, set0, cleared, siteIds[]}
  week          Week     @relation(fields: [weekId], references: [id], onDelete: Cascade)
}
```

Status key labels live in code (`lib/keys.ts`), not in the database:

```ts
export const STATUS_KEYS = {
  working: { 1: "Working", [-1]: "Not working", 0: "Repairs" },
  install: { 1: "Installed", [-1]: "Not installed", 0: "Yet to be installed" },
} as const;
```

---

## 5. Business rules

### 5.1 Weeks
- `weekStartOf(date)` returns that date's Monday. Saturday and Sunday are not selectable in the UI. If a weekend date reaches the API, reject it with 400.
- Week label: `Week {isoWeek}` plus `21 – 25 Dec 2026`. Short form: `Wk 52 · 21–25 Dec`.
- A `Week` row is created on the first save for that week. Viewing an empty week does not create one.
- The admin can open any past week and the current week. Future weeks are read-only and can't be saved.

### 5.2 Statuses
- Tapping a square cycles: not set → **1** → **-1** → **0** → not set.
- A "fault" is a value of **-1 or 0**.
- **% working** for an item in a week = count(1) ÷ count(values set), ignoring not-set and inactive sites. Show "–" when nothing is set. Never divide by a fixed number. (The old workbook divided by 48 or 45 and skipped columns; don't copy that.)
- **Cabins checked** in a week = active sites with at least one value set that week.
- **Keeps failing** = active sites with at least one fault (`-1` or `0`) in each of the last **3 or more consecutive** saved weeks, up to the newest week. List them with the number of weeks and the items that are failing.

### 5.3 Copy last week
- "Copy last week" takes all values from the most recent earlier week into the current draft, on the client only. It replaces the draft's values and is **not saved** until Save. Notes and visit days are not copied.

### 5.4 Save flow (D6)
1. The client tracks a draft: changed cells, visit days, notes, and the week's status key.
2. **Save week** opens the pop-up. It shows: week and today's weekday, cabins changed, counts of new -1 and 0 values, an "Inspector's name" input (required, trimmed, 2–60 chars), chips with recent names, Cancel and Save week.
3. With an empty name, show the inline error "Enter the inspector's name to save." and don't send anything.
4. `POST /api/weeks/{weekStart}/save` with:
   ```json
   { "statusKey": "working",
     "inspectorName": "K. Mensah",
     "baseUpdatedAt": "2026-12-23T10:00:00Z",
     "cells":  [{ "siteId": "s03", "itemId": "cmp", "value": -1 }, { "siteId": "s03", "itemId": "imsi", "value": null }],
     "visits": [{ "siteId": "s03", "visitDay": 3, "note": "No power since Mon." }] }
   ```
5. In one transaction:
   - upsert the Week (and its statusKey)
   - upsert StatusEntry for each non-null value and delete it for `null`
   - for **every site touched** by cells or visits, upsert SiteVisit with `inspectorName` set to this name (also the given visitDay and note). If no visitDay is given for a touched site, set it to today's weekday when today is inside the week.
   - create a SaveEvent.
6. If `baseUpdatedAt` doesn't match the week's `updatedAt`, return 409. The UI then says "This week changed in another tab. Reload to see the latest." This only guards against two open tabs.
7. On success, close the pop-up, clear the dirty state and show a toast: "Week saved: 14 cabins by K. Mensah".
8. Leaving the page with unsaved changes shows the browser's leave-page warning.

### 5.5 Register
- Sites are deactivated, never hard-deleted. History keeps them, and reports for past weeks still include them.
- Warnings are computed live on the Sites page: duplicate cabin numbers, duplicate serials, and missing serials.
- Reordering equipment `tilePosition` changes the tile layout and the export row order.

---

## 6. Visual design (dark only)

### 6.1 Tokens
```css
:root {
  --bg:#14171b;    /* page ground */
  --top:#0d0f12;   /* header band, footer bar, inputs */
  --card:#1d2126;  --card-2:#23282e;  /* cards, selected tile */
  --ink:#ece6da;   /* main text (warm off-white) */
  --mute:#9a9385;  /* secondary text */
  --line:#2e343b;  /* borders */
  --lat:#d9703f;   /* laterite accent: primary buttons, selection, active tab */
  --ok:#3a9a6e;    /* 1  */   --ok-text:#6fd0a0;
  --bad:#e0463e;   /* -1 */   --bad-text:#ff7a72;
  --rep:#e8a92a;   /* 0  */   --rep-text:#f2c25c;   /* text on --rep fill: #2a1c00 */
  --unset:#4a5059; /* dashed border for not set */
}
```
- Headings, numbers, labels, tabs and buttons use **Barlow Condensed** 500/700. Body text uses **Barlow** 400/500, 13–16 px.
- Radius is 8–10 px on controls and tiles, 12–14 px on cards. Borders are 1 px `--line`. No gradients or shadows, except the modal backdrop `rgba(0,0,0,.6)`.
- **No text wrapping** in titles, buttons, tabs or status pills (`white-space:nowrap`). Site names in tiles may take **2 lines** (line-clamp 2), never ellipsis to 2–3 letters.
- Minimum tap target is 44 px on mobile. Focus ring: 2 px `--lat`.

### 6.2 Shared layout
- **Header band** (`--top`): eyebrow "Cabin occupancy · northern sector" (13 px, `--lat`), then the page title in 28–30 px Condensed 700, with the subtitle in `--mute` 500 on the same line (wraps as a unit on narrow screens). Tabs on the right: Board · History · Report · Sites · sign-out icon. The active tab has a 3 px `--lat` underline.
- **Phone (<700 px):** the header shrinks to the title and the key number. Tabs move to a fixed bottom tab bar with icons (layout-grid, history, file-spreadsheet, building).

---

## 7. Screens

### 7.1 Sign in (`/login`)
- Two columns on desktop, stacked on a phone. Left (`--top`): "Northern sector", "Cabin occupancy" in 34 px, one line about the system, and a small decorative row of mini 3×3 tiles. Right: "Admin sign in" with Username, Password, an inline error and a full-width Sign in button.
- Wrong credentials show "Username or password is incorrect." Lock out for 5 minutes after 5 failures from one IP (in memory).

### 7.2 Board (`/` → current week, `/week/{yyyy-mm-dd}`)
- **Header:** "Week 52" + "21 – 25 Dec 2026", previous/next arrows and a date picker (weekends disabled). Progress ring with "41/50 cabins checked". A Mon–Fri day strip with the number of cabins visited each day, today highlighted in `--lat`. A counts line: working (1), not working (-1), repairs (0), not set. A status key select (Working / Installation).
- **Body:** cards per command in `sortOrder`. Each card heading shows the command name and "N with faults" (red text) or "all clear" (muted). Tiles sit in a grid (`minmax(124px,1fr)`), each showing the site name, `#cabin`, and the 3×3 grid of item squares (`shortLabel`, coloured by value, dashed when not set). Tapping a square cycles its value. Tapping the tile body selects the cabin.
- **Detail panel** (right column, 200 px; a bottom sheet on phones): command, site name, "Cabin 47 · serial 230103" (or "serial missing" in amber), then 9 rows of `shortLabel` · name · status pill with label and number. On phones these are 3 large buttons per item. Below: a Visited day picker (M T W T F), a Note field, and Previous / Next cabin buttons in register order.
- **Toolbar:** Copy last week, Fill blanks with 1, Clear week draft (with confirm).
- **Footer bar** (`--top`): key legend "Working 1 · Not working -1 · Repairs 0" (labels follow the week's key), an Unsaved indicator, and the **Save week** button that opens the pop-up (section 5.4).

### 7.3 History (`/history`)
- Header: "History" + "N weeks on file". Right side: average % working across all weeks.
- Week cards, newest first. Each shows the week label and dates, a strip of 50 small squares (one per site in register order, coloured by its worst value that week: -1 > 0 > 1 > not set), "N cabins with faults · inspector names", % working and an Open link to the Board.
- Side card "Keeps failing" (section 5.2).
- Delete week: inside the week's Board, an overflow menu has "Delete this week" with a confirm dialog.

### 7.4 Report (`/report`)
- Period chips: each month with data, "Last 4 weeks", and "Custom weeks…" (two week pickers, from and to).
- Preview: a heat grid of items × weeks with % working. Cell tones: ≥97% solid green, ≥90% dark green, ≥85% amber, below that red. The in-progress current week is shown at 50% opacity. Below it, a faults table: week, day, command, site, cabin, equipment, status, inspector, note.
- Checklist of sheets: Summary, Faults, Grid (on by default) and Cabin register (off). A **Download .xlsx** button calls `GET /api/report.xlsx?from=YYYY-MM-DD&to=YYYY-MM-DD&sheets=summary,faults,grid`.

### 7.5 Sites (`/sites`)
- Header: "Sites" + "50 cabins · 19 commands".
- **Cabin register:** grouped by command, with editable fields (site name, command select, cabin no, serial no) that save on blur. Warning chips sit next to rows ("no serial", "same as Namoo Border Post"), with a summary banner of things to check. "+ Add cabin", and Deactivate (with confirm). Drag to reorder within a command (or up/down buttons).
- **Commands:** add or rename, and reorder.
- **Tile layout:** a 3×3 preview of the equipment. Drag to reorder (`tilePosition`), edit the name and short label (≤5 chars), "+ Add equipment" (an item beyond 9 adds a 4th tile row), deactivate.
- **Status keys:** read-only reference of both key sets.

---

## 8. Excel export (ExcelJS)

File name: `Cabins Occupancy Report {YYYY-MM}.xlsx` for a month, or `… {from} to {to}.xlsx` for a range. Value fills use Excel's standard pale fills: **1 → `C6EFCE`**, **-1 → `FFC7CE`**, **0 → `FFEB9C`**. Header row: bold white on `1D2126`. Dates are real Excel dates (`dd mmm yyyy`) and percentages are numbers with format `0%`.

### 8.1 Sheet "Summary"
- Row 1: `Cabin occupancy report: {period}` (bold, 14). Row 2: `Generated {date} · {n} active cabins · {w} week(s)`.
- Row 4 headers: `Week start | Week | Equipment | {label 1} (1) | {label -1} (-1) | {label 0} (0) | Not set | % working`.
- One row per item per week, then a bold "All equipment" row per week with a medium bottom border. Freeze row 4.

### 8.2 Sheet "Faults"
- Headers: `Week start | Visit day | Operational command | Site | Cabin no | Serial no | Equipment | Value | Status | Inspector | Note`.
- One row per value of -1 or 0, ordered by week, command order, site order, then tile position. The Value cell is filled. Autofilter on, freeze row 1.

### 8.3 Sheet "Grid" (the original workbook layout)
- Row 1: `Operational Command`, then the command names merged across their site columns. Row 2: `Site Name`. Row 3: `Cabin No`. Row 4: `Serial No`. Columns A–B hold the row labels and sites start at column C.
- For each week: one row `Inspected by` with each site's inspector name for that week (blank if none), then 9 rows (one per item) with col A = week start date (first row only), col B = item name, then each site's value (1 / -1 / 0 / blank) with fills. Trailing columns: `Count 1`, `Count -1`, `Count 0` as `COUNTIF` formulas over that row, and `% working` = `IFERROR(c1/(c1+cm1+c0),"")`. Add a medium bottom border after each week block.
- A KEYS block under the grid: `1 = {label}`, `-1 = {label}`, `0 = {label}`, mirroring the original sheet's key section.
- Freeze panes at C5.

### 8.4 Sheet "Cabin register" (optional)
- `Command | Site | Cabin no | Serial no | Active`.

Verify the export by opening it with ExcelJS in a test and checking the cell values (section 12).

---

## 9. API and project layout

```
app/
  login/page.tsx
  (app)/layout.tsx            # header band, tabs, auth guard
  (app)/page.tsx              # redirect → /week/{current Monday}
  (app)/week/[start]/page.tsx # Board
  (app)/history/page.tsx
  (app)/report/page.tsx
  (app)/sites/page.tsx
  api/auth/login/route.ts     POST {username,password}
  api/auth/logout/route.ts    POST
  api/weeks/[start]/route.ts  GET (week + entries + visits), DELETE
  api/weeks/[start]/save/route.ts  POST (section 5.4)
  api/weeks/route.ts          GET list with per-week aggregates (History)
  api/inspectors/recent/route.ts   GET last 10 distinct names
  api/sites/route.ts          GET, POST
  api/sites/[id]/route.ts     PATCH, (deactivate via PATCH active:false)
  api/commands/route.ts       GET, POST, PATCH order
  api/equipment/route.ts      GET, POST, PATCH order
  api/report.xlsx/route.ts    GET ?from&to&sheets
lib/
  db.ts  auth.ts  keys.ts  weeks.ts  stats.ts  export.ts  validation.ts
prisma/
  schema.prisma  seed.ts  seed-data/ (commands.json, sites.json, equipment.json, statuses.csv)
middleware.ts                 # redirect to /login without a session; 401 for /api/*
```

`lib/stats.ts` holds the pure functions (percentages, cabins checked, worst value, keeps failing, fault list). Both the UI and the export use them, and they're unit-tested.

---

## 10. Seed data (extracted from `Cabins_Occupancy_Report_2026.xlsx`)

Create `prisma/seed-data/` files from the tables below, and a `prisma/seed.ts` that:
1. upserts commands, sites and equipment
2. creates one `Week` per row in 10.4 with `source = "import"`, `sourceDate`, `statusKey`
3. inserts `StatusEntry` rows from the CSV in 10.5
4. creates `SiteVisit` rows for each imported week and site with `inspectorName = null`, `visitDay = null`
5. runs the verification checks in 12.2 and exits non-zero if any fails.

The seed must be idempotent: running it twice gives the same database.

### 10.1 Operational commands (19)

| id | name | sort_order |
|---|---|---|
| paga | Paga | 1 |
| zebilla | Zebilla | 2 |
| mognori | Mognori | 3 |
| kulungugu | Kulungugu | 4 |
| pulimakom | Pulimakom | 5 |
| bunkprugu | Bunkprugu | 6 |
| wonjuga | Wonjuga | 7 |
| saboba | Saboba | 8 |
| tatale | Tatale | 9 |
| wechia | Wechia | 10 |
| nadowli-kaleo | Nadowli / Kaleo | 11 |
| lawra | Lawra | 12 |
| nandom | Nandom | 13 |
| hamile | Hamile | 14 |
| tumu | Tumu | 15 |
| sawla-tuna-kalba | Sawla Tuna Kalba | 16 |
| bole | Bole | 17 |
| tamale | Tamale | 18 |
| namoo | Namoo | 19 |

### 10.2 Sites / cabins (50)

Order is the column order of the spreadsheet (left to right). `serial_no` is text; empty means missing in the source. Cabin numbers are text so leading zeros are kept.

| id | sort_order | command_id | site_name | cabin_no | serial_no |
|---|---|---|---|---|---|
| s01 | 1 | paga | Amuntanga Sirigu Hill | 41 | 230093 |
| s02 | 2 | paga | Gware Paga Border | 23 | 230044 |
| s03 | 3 | paga | Pindai | 47 | 230103 |
| s04 | 4 | zebilla | Widnaba | 39 | 230091 |
| s05 | 5 | zebilla | Gatuse | 15 | 230018 |
| s06 | 6 | zebilla | Sapelliga | 20 | 230097 |
| s07 | 7 | mognori | Bansi Bin 01 | 19 | 230026 |
| s08 | 8 | mognori | Goumakotari | 16 | 230019 |
| s09 | 9 | kulungugu | Chimota | 30 | 230162 |
| s10 | 10 | kulungugu | Cinkom | 22 | 230029 |
| s11 | 11 | kulungugu | Gambrugu | 29 | 230054 |
| s12 | 12 | pulimakom | Widana Bimpela | 21 | 230028 |
| s13 | 13 | pulimakom | Pulimakom Point 2 | 36 | 230083 |
| s14 | 14 | pulimakom | Kongo Nadjoiu | 43 | 230099 |
| s15 | 15 | pulimakom | Woriyanga | 37 | 230084 |
| s16 | 16 | pulimakom | Tambalong | 18 | 230021 |
| s17 | 17 | bunkprugu | Mambabga | 38 | 230085 |
| s18 | 18 | bunkprugu | Gbadoug | 24 | 230045 |
| s19 | 19 | bunkprugu | Pagnatik | 01 |  |
| s20 | 20 | bunkprugu | Kingkango | 28 | 230053 |
| s21 | 21 | wonjuga | Bukasu Hill 02 | 03 | 220084 |
| s22 | 22 | wonjuga | Wenchiki | 07 | 220132 |
| s23 | 23 | wonjuga | Yorgu | 05 | 220086 |
| s24 | 24 | wonjuga | Tinchango Fishing Camp | 06 | 220087 |
| s25 | 25 | saboba | Kumateer | 10 | 220135 |
| s26 | 26 | saboba | Boakolyn | 09 | 220134 |
| s27 | 27 | saboba | Boagban | 50 | 230106 |
| s28 | 28 | saboba | Kpalba | 08 | 220133 |
| s29 | 29 | tatale | Sheini | 31 | 230068 |
| s30 | 30 | tatale | Bitchabe Top | 17 | 230020 |
| s31 | 31 | tatale | Sanguli | 04 | 220085 |
| s32 | 32 | tatale | Nantchamba | 49 | 230105 |
| s33 | 33 | wechia | Dabo | 27 | 230052 |
| s34 | 34 | nadowli-kaleo | Saan | 33 | 230070 |
| s35 | 35 | lawra | Dipke | 34 | 230071 |
| s36 | 36 | nandom | Kokoligu Gbarakuri | 32 | 230069 |
| s37 | 37 | hamile | Hamile Border Post | 02 |  |
| s38 | 38 | hamile | Beat 4 | 48 | 230104 |
| s39 | 39 | hamile | Fielmuo | 45 | 230101 |
| s40 | 40 | tumu | Gwollu | 26 | 230047 |
| s41 | 41 | tumu | Tumu Border Post | 46 | 230102 |
| s42 | 42 | sawla-tuna-kalba | Sarru | 13 | 220160 |
| s43 | 43 | bole | Nsunua (Jentige) | 11 | 220158 |
| s44 | 44 | bole | Chache | 14 | 220161 |
| s45 | 45 | tamale | NSB Tamale | 12 | 220159 |
| s46 | 46 | namoo | Awissi Central (Big Tree) | 42 | 230094 |
| s47 | 47 | namoo | Sikabisi Bongo - 1 | 25 | 230046 |
| s48 | 48 | namoo | Namoo Border Post | 40 | 230092 |
| s49 | 49 | namoo | Vuvuu | 40 | 230092 |
| s50 | 50 | namoo | Tagayili | 40 | 230092 |

### 10.3 Equipment items (9)

`tile_position` is 1–9, left to right, top to bottom in the 3×3 tile. `expected_qty` is the TQTY column from the DEC 26 sheet (sites expected to have the item); keep it as reference data only, it is not used for % calculations.

| id | short_label | name | tile_position | expected_qty |
|---|---|---|---|---|
| t4d | T4D | Terra 4D | 1 | 50 |
| ecl | ECL | Eclipse Camera (Infiniti-Optics) or Axis Camera | 2 | 45 |
| tr1 | TR1 | Triton Camera (Infiniti-Optics) (1) | 3 | 45 |
| tr2 | TR2 | Triton Camera (Infiniti-Optics) (2) | 4 | 45 |
| cmp | CMP | Compressor PC | 5 | 45 |
| rpl | RPL | Replay PC | 6 | 45 |
| stl | STL | Starlink Standard | 7 | 45 |
| imsi | IMSI | IMSI | 8 | 45 |
| elec | PWR | Electricity | 9 | 45 |

### 10.4 Imported inspection weeks (7)

The spreadsheet dates are all Tuesdays. Each maps to the Monday–Friday week that contains it. `visit_day` is unknown for imported data (store null). The inspector is not imported (see 11.3).

| week_start (Mon) | week_end (Fri) | ISO week | source sheet | source date | status_key |
|---|---|---|---|---|---|
| 2026-11-02 | 2026-11-06 | 45 | NOV 26 | 2026-11-03 | working |
| 2026-11-09 | 2026-11-13 | 46 | NOV 26 | 2026-11-10 | working |
| 2026-11-16 | 2026-11-20 | 47 | NOV 26 | 2026-11-17 | working |
| 2026-11-23 | 2026-11-27 | 48 | NOV 26 | 2026-11-24 | working |
| 2026-11-30 | 2026-12-04 | 49 | DEC 26 | 2026-12-01 | install |
| 2026-12-07 | 2026-12-11 | 50 | DEC 26 | 2026-12-08 | install |
| 2026-12-14 | 2026-12-18 | 51 | DEC 26 | 2026-12-15 | install |

### 10.5 Imported statuses (350 rows = 7 weeks × 50 sites)

One row per week per site. Columns are equipment ids; values are the spreadsheet keys `1`, `-1`, `0` (no blanks exist in the source). Load each value as one `status_entries` row.

```csv
week_start,site_id,t4d,ecl,tr1,tr2,cmp,rpl,stl,imsi,elec
2026-11-02,s01,1,1,1,1,1,1,1,1,1
2026-11-02,s02,1,1,1,1,1,1,1,1,1
2026-11-02,s03,1,1,1,1,1,1,1,1,1
2026-11-02,s04,1,1,1,1,1,1,1,1,1
2026-11-02,s05,1,1,1,1,1,1,1,1,1
2026-11-02,s06,1,1,1,1,1,1,1,1,1
2026-11-02,s07,1,1,1,1,1,1,1,1,1
2026-11-02,s08,1,1,1,1,1,1,1,1,1
2026-11-02,s09,1,1,1,1,1,1,1,1,1
2026-11-02,s10,1,1,1,1,1,1,1,1,1
2026-11-02,s11,1,1,1,1,1,1,1,1,1
2026-11-02,s12,1,1,1,1,1,1,1,1,1
2026-11-02,s13,1,1,1,1,1,1,-1,1,1
2026-11-02,s14,1,1,1,1,1,1,1,1,1
2026-11-02,s15,1,1,1,1,1,1,1,1,1
2026-11-02,s16,1,1,1,1,1,1,1,1,1
2026-11-02,s17,1,1,1,1,1,1,1,1,1
2026-11-02,s18,1,1,1,1,1,1,1,1,1
2026-11-02,s19,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-02,s20,1,1,1,1,1,1,1,1,1
2026-11-02,s21,1,1,1,1,1,1,1,1,1
2026-11-02,s22,1,1,1,1,1,1,1,1,1
2026-11-02,s23,1,1,1,1,1,1,1,1,1
2026-11-02,s24,1,1,1,1,1,1,1,1,1
2026-11-02,s25,1,1,1,1,1,1,1,1,1
2026-11-02,s26,1,1,1,1,1,1,1,1,1
2026-11-02,s27,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-02,s28,1,1,1,1,1,1,1,1,1
2026-11-02,s29,1,1,1,1,1,1,1,1,1
2026-11-02,s30,1,1,1,1,1,1,1,1,1
2026-11-02,s31,1,1,1,1,1,1,1,1,1
2026-11-02,s32,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-02,s33,1,1,1,1,1,1,1,1,1
2026-11-02,s34,1,1,1,1,1,1,1,1,1
2026-11-02,s35,1,1,1,1,1,1,1,1,1
2026-11-02,s36,1,1,1,1,1,1,1,1,1
2026-11-02,s37,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-02,s38,1,1,1,1,1,1,1,1,1
2026-11-02,s39,1,1,1,1,1,1,1,1,1
2026-11-02,s40,1,1,1,1,1,1,1,1,1
2026-11-02,s41,1,1,1,1,1,1,1,1,1
2026-11-02,s42,1,1,1,1,1,1,1,1,1
2026-11-02,s43,1,1,1,1,1,1,1,1,1
2026-11-02,s44,1,0,1,1,1,1,1,1,1
2026-11-02,s45,1,1,1,1,1,1,1,1,1
2026-11-02,s46,1,1,1,1,1,1,1,1,1
2026-11-02,s47,1,1,1,1,1,1,1,1,1
2026-11-02,s48,1,1,1,1,1,1,1,1,1
2026-11-02,s49,1,1,1,1,1,1,1,1,1
2026-11-02,s50,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-09,s01,1,1,1,1,1,1,1,1,1
2026-11-09,s02,1,1,1,1,1,1,1,1,1
2026-11-09,s03,1,1,1,1,1,1,1,1,1
2026-11-09,s04,1,1,1,1,1,1,1,1,1
2026-11-09,s05,1,1,1,1,1,1,1,1,1
2026-11-09,s06,1,1,1,1,1,1,1,1,1
2026-11-09,s07,1,1,1,1,1,1,1,1,1
2026-11-09,s08,1,1,1,1,1,1,1,1,1
2026-11-09,s09,1,1,1,1,1,1,1,1,1
2026-11-09,s10,1,1,1,1,1,1,1,1,1
2026-11-09,s11,1,1,1,1,1,1,1,1,1
2026-11-09,s12,1,1,1,1,1,1,1,1,1
2026-11-09,s13,1,1,1,1,1,1,-1,1,1
2026-11-09,s14,1,1,1,1,1,1,1,1,1
2026-11-09,s15,1,1,1,1,1,1,1,1,1
2026-11-09,s16,1,1,1,1,1,1,1,1,1
2026-11-09,s17,1,1,1,1,1,1,1,1,1
2026-11-09,s18,1,1,1,1,1,1,1,1,1
2026-11-09,s19,-1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-09,s20,1,1,1,1,1,1,1,1,1
2026-11-09,s21,1,1,1,1,1,1,1,1,1
2026-11-09,s22,1,1,1,1,1,1,1,1,1
2026-11-09,s23,1,1,1,1,1,1,1,1,1
2026-11-09,s24,1,1,1,1,1,1,1,1,1
2026-11-09,s25,1,1,1,1,1,1,1,1,1
2026-11-09,s26,1,1,1,1,1,1,1,1,1
2026-11-09,s27,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-09,s28,1,1,1,1,1,1,1,1,1
2026-11-09,s29,1,1,1,1,1,1,1,1,1
2026-11-09,s30,1,1,1,1,1,1,1,1,1
2026-11-09,s31,1,1,1,1,1,1,1,1,1
2026-11-09,s32,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-09,s33,1,1,1,1,1,1,1,1,1
2026-11-09,s34,1,1,1,1,1,1,1,1,1
2026-11-09,s35,1,1,1,1,1,1,1,1,1
2026-11-09,s36,1,1,1,1,1,1,1,1,1
2026-11-09,s37,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-09,s38,1,1,1,1,1,1,1,1,1
2026-11-09,s39,1,1,1,1,1,1,1,1,1
2026-11-09,s40,1,1,1,1,1,1,1,1,1
2026-11-09,s41,1,1,1,1,1,1,1,1,1
2026-11-09,s42,1,1,1,1,1,1,1,1,1
2026-11-09,s43,1,1,1,1,1,1,1,1,1
2026-11-09,s44,1,0,1,1,1,1,1,1,1
2026-11-09,s45,1,1,1,1,1,1,1,1,1
2026-11-09,s46,1,1,1,1,1,1,1,1,1
2026-11-09,s47,1,1,1,1,1,1,1,1,1
2026-11-09,s48,1,1,1,1,1,1,1,1,1
2026-11-09,s49,1,1,1,1,1,1,1,1,1
2026-11-09,s50,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-16,s01,1,1,1,1,1,1,1,1,1
2026-11-16,s02,1,1,1,1,1,1,1,1,1
2026-11-16,s03,1,1,1,1,1,1,1,1,1
2026-11-16,s04,1,1,1,1,1,1,1,1,1
2026-11-16,s05,1,1,1,1,1,1,1,1,1
2026-11-16,s06,1,1,1,1,1,1,1,1,1
2026-11-16,s07,1,1,1,1,1,1,1,1,1
2026-11-16,s08,1,1,1,1,1,1,1,1,1
2026-11-16,s09,1,1,1,1,1,1,1,1,1
2026-11-16,s10,1,1,1,1,1,1,1,1,1
2026-11-16,s11,1,1,1,1,1,1,1,1,1
2026-11-16,s12,1,1,1,1,1,1,1,1,1
2026-11-16,s13,1,1,1,1,1,1,-1,1,1
2026-11-16,s14,1,1,1,1,1,1,1,1,1
2026-11-16,s15,1,1,1,1,1,1,1,1,1
2026-11-16,s16,1,1,1,1,1,1,1,1,1
2026-11-16,s17,1,1,1,1,1,1,1,1,1
2026-11-16,s18,1,1,1,1,1,1,1,1,1
2026-11-16,s19,-1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-16,s20,1,1,1,1,1,1,1,1,1
2026-11-16,s21,1,1,1,1,1,1,1,1,1
2026-11-16,s22,1,1,1,1,1,1,1,1,1
2026-11-16,s23,1,1,1,1,1,1,1,1,1
2026-11-16,s24,1,1,1,1,1,1,1,1,1
2026-11-16,s25,1,1,1,1,1,1,1,1,1
2026-11-16,s26,1,1,1,1,1,1,1,1,1
2026-11-16,s27,-1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-16,s28,1,1,1,1,1,1,1,1,1
2026-11-16,s29,1,1,1,1,1,1,1,1,1
2026-11-16,s30,1,1,1,1,1,1,1,1,1
2026-11-16,s31,1,1,1,1,1,1,1,1,1
2026-11-16,s32,-1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-16,s33,1,1,1,1,1,1,1,1,1
2026-11-16,s34,1,1,1,1,1,1,1,1,1
2026-11-16,s35,1,1,1,1,1,1,1,1,1
2026-11-16,s36,1,1,1,1,1,1,1,1,1
2026-11-16,s37,-1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-16,s38,1,1,1,1,1,1,1,1,1
2026-11-16,s39,1,1,1,1,1,1,1,1,1
2026-11-16,s40,1,1,1,1,1,1,1,1,1
2026-11-16,s41,1,1,1,1,1,1,1,1,1
2026-11-16,s42,1,1,1,1,1,1,1,1,1
2026-11-16,s43,1,1,1,1,1,1,1,1,1
2026-11-16,s44,1,0,1,1,1,1,1,1,1
2026-11-16,s45,1,1,1,1,1,1,1,1,1
2026-11-16,s46,1,1,1,1,1,1,1,1,1
2026-11-16,s47,1,1,1,1,1,1,1,1,1
2026-11-16,s48,1,1,1,1,1,1,1,1,1
2026-11-16,s49,1,1,1,1,1,1,1,1,1
2026-11-16,s50,-1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-23,s01,1,1,1,1,1,1,1,1,1
2026-11-23,s02,1,1,1,1,1,1,1,1,1
2026-11-23,s03,1,1,1,1,1,1,1,1,1
2026-11-23,s04,1,1,1,1,1,1,1,1,1
2026-11-23,s05,1,1,1,1,1,1,1,1,1
2026-11-23,s06,1,1,1,1,1,1,1,1,1
2026-11-23,s07,1,1,1,1,1,1,1,1,1
2026-11-23,s08,1,1,1,1,1,1,1,1,1
2026-11-23,s09,1,1,1,1,1,1,1,1,1
2026-11-23,s10,1,1,1,1,1,1,1,1,1
2026-11-23,s11,1,1,1,1,1,1,1,1,1
2026-11-23,s12,1,1,1,1,1,1,1,1,1
2026-11-23,s13,1,1,1,1,1,1,-1,1,1
2026-11-23,s14,1,1,1,1,1,1,1,1,1
2026-11-23,s15,1,1,1,1,1,1,1,1,1
2026-11-23,s16,1,1,1,1,1,1,1,1,1
2026-11-23,s17,1,1,1,1,1,1,1,1,1
2026-11-23,s18,1,1,1,1,1,1,1,1,1
2026-11-23,s19,-1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-23,s20,1,1,1,1,1,1,1,1,1
2026-11-23,s21,1,1,1,1,1,1,1,1,1
2026-11-23,s22,1,1,1,1,1,1,1,1,1
2026-11-23,s23,1,1,1,1,1,1,1,1,1
2026-11-23,s24,1,1,1,1,1,1,1,1,1
2026-11-23,s25,1,1,1,1,1,1,1,1,1
2026-11-23,s26,1,1,1,1,1,1,1,1,1
2026-11-23,s27,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-23,s28,1,1,1,1,1,1,1,1,1
2026-11-23,s29,1,1,1,1,1,1,1,1,1
2026-11-23,s30,1,1,1,1,1,1,1,1,1
2026-11-23,s31,1,1,1,1,1,1,1,1,1
2026-11-23,s32,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-23,s33,1,1,1,1,1,1,1,1,1
2026-11-23,s34,1,1,1,1,1,1,1,1,1
2026-11-23,s35,1,1,1,1,1,1,1,1,1
2026-11-23,s36,1,1,1,1,1,1,1,1,1
2026-11-23,s37,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-23,s38,1,1,1,1,1,1,1,1,1
2026-11-23,s39,1,1,1,1,1,1,1,1,1
2026-11-23,s40,1,1,1,1,1,1,1,1,1
2026-11-23,s41,1,1,1,1,1,1,1,1,1
2026-11-23,s42,1,1,1,1,1,1,1,1,1
2026-11-23,s43,1,1,1,1,1,1,1,1,1
2026-11-23,s44,1,0,1,1,1,1,1,1,1
2026-11-23,s45,1,1,1,1,1,1,1,1,1
2026-11-23,s46,1,1,1,1,1,1,1,1,1
2026-11-23,s47,1,1,1,1,1,1,1,1,1
2026-11-23,s48,1,1,1,1,1,1,1,1,1
2026-11-23,s49,1,1,1,1,1,1,1,1,1
2026-11-23,s50,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-30,s01,1,1,1,1,1,1,1,1,1
2026-11-30,s02,1,1,1,1,1,1,1,1,1
2026-11-30,s03,1,1,1,1,1,1,1,1,1
2026-11-30,s04,1,1,1,1,1,1,1,1,1
2026-11-30,s05,1,1,1,1,1,1,1,1,1
2026-11-30,s06,1,1,1,1,1,1,1,1,1
2026-11-30,s07,1,1,1,1,1,1,1,1,1
2026-11-30,s08,1,1,1,1,1,1,1,1,1
2026-11-30,s09,1,1,1,1,1,1,1,1,1
2026-11-30,s10,1,1,1,1,1,1,1,1,1
2026-11-30,s11,1,1,1,1,1,1,1,1,1
2026-11-30,s12,1,1,1,1,1,1,1,1,1
2026-11-30,s13,1,1,1,1,1,1,-1,1,1
2026-11-30,s14,1,1,1,1,1,1,1,1,1
2026-11-30,s15,1,1,1,1,1,1,1,1,1
2026-11-30,s16,1,1,1,1,1,1,1,1,1
2026-11-30,s17,1,1,1,1,1,1,1,1,1
2026-11-30,s18,1,1,1,1,1,1,1,1,1
2026-11-30,s19,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-30,s20,1,1,1,1,1,1,1,1,1
2026-11-30,s21,1,1,1,1,1,1,1,1,1
2026-11-30,s22,1,1,1,1,1,1,1,1,1
2026-11-30,s23,1,1,1,1,1,1,1,1,1
2026-11-30,s24,1,1,1,1,1,1,1,1,1
2026-11-30,s25,1,1,1,1,1,1,1,1,1
2026-11-30,s26,1,1,1,1,1,1,1,1,1
2026-11-30,s27,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-30,s28,1,1,1,1,1,1,1,1,1
2026-11-30,s29,1,1,1,1,1,1,1,1,1
2026-11-30,s30,1,1,1,1,1,1,1,1,1
2026-11-30,s31,1,1,1,1,1,1,1,1,1
2026-11-30,s32,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-30,s33,1,1,1,1,1,1,1,1,1
2026-11-30,s34,1,1,1,1,1,1,1,1,1
2026-11-30,s35,1,1,1,1,1,1,1,1,1
2026-11-30,s36,1,1,1,1,1,1,1,1,1
2026-11-30,s37,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-11-30,s38,1,1,1,1,1,1,1,1,1
2026-11-30,s39,1,1,1,1,1,1,1,1,1
2026-11-30,s40,1,1,1,1,1,1,1,1,1
2026-11-30,s41,1,1,1,1,1,1,1,1,1
2026-11-30,s42,1,1,1,1,1,1,1,1,1
2026-11-30,s43,1,1,1,1,1,1,1,1,1
2026-11-30,s44,1,0,1,1,1,1,1,1,1
2026-11-30,s45,1,1,1,1,1,1,1,1,1
2026-11-30,s46,1,1,1,1,1,1,1,1,1
2026-11-30,s47,1,1,1,1,1,1,1,1,1
2026-11-30,s48,1,1,1,1,1,1,1,1,1
2026-11-30,s49,1,1,1,1,1,1,1,1,1
2026-11-30,s50,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-12-07,s01,1,1,1,1,1,1,1,1,1
2026-12-07,s02,1,1,1,1,1,1,1,1,1
2026-12-07,s03,1,1,1,1,1,1,1,1,1
2026-12-07,s04,1,1,1,1,1,1,1,1,1
2026-12-07,s05,1,1,1,1,1,1,1,1,1
2026-12-07,s06,1,1,1,1,1,1,1,1,1
2026-12-07,s07,1,1,1,1,1,1,1,1,1
2026-12-07,s08,1,1,1,1,1,1,1,1,1
2026-12-07,s09,1,1,1,1,1,1,1,1,1
2026-12-07,s10,1,1,1,1,1,1,1,1,1
2026-12-07,s11,1,1,1,1,1,1,1,1,1
2026-12-07,s12,1,1,1,1,1,1,1,1,1
2026-12-07,s13,1,1,1,1,1,1,-1,1,1
2026-12-07,s14,1,1,1,1,1,1,1,1,1
2026-12-07,s15,1,1,1,1,1,1,1,1,1
2026-12-07,s16,1,1,1,1,1,1,1,1,1
2026-12-07,s17,1,1,1,1,1,1,1,1,1
2026-12-07,s18,1,1,1,1,1,1,1,1,1
2026-12-07,s19,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-12-07,s20,1,1,1,1,1,1,1,1,1
2026-12-07,s21,1,1,1,1,1,1,1,1,1
2026-12-07,s22,1,1,1,1,1,1,1,1,1
2026-12-07,s23,1,1,1,1,1,1,1,1,1
2026-12-07,s24,1,1,1,1,1,1,1,1,1
2026-12-07,s25,1,1,1,1,1,1,1,1,1
2026-12-07,s26,1,1,1,1,1,1,1,1,1
2026-12-07,s27,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-12-07,s28,1,1,1,1,1,1,1,1,1
2026-12-07,s29,1,1,1,1,1,1,1,1,1
2026-12-07,s30,1,1,1,1,1,1,1,1,1
2026-12-07,s31,1,1,1,1,1,1,1,1,1
2026-12-07,s32,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-12-07,s33,1,1,1,1,1,1,1,1,1
2026-12-07,s34,1,1,1,1,1,1,1,1,1
2026-12-07,s35,1,1,1,1,1,1,1,1,1
2026-12-07,s36,1,1,1,1,1,1,1,1,1
2026-12-07,s37,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-12-07,s38,1,1,1,1,1,1,1,1,1
2026-12-07,s39,1,1,1,1,1,1,1,1,1
2026-12-07,s40,1,1,1,1,1,1,1,1,1
2026-12-07,s41,1,1,1,1,1,1,1,1,1
2026-12-07,s42,1,1,1,1,1,1,1,1,1
2026-12-07,s43,1,1,1,1,1,1,1,1,1
2026-12-07,s44,1,0,1,1,1,1,1,1,1
2026-12-07,s45,1,1,1,1,1,1,1,1,1
2026-12-07,s46,1,1,1,1,1,1,1,1,1
2026-12-07,s47,1,1,1,1,1,1,1,1,1
2026-12-07,s48,1,1,1,1,1,1,1,1,1
2026-12-07,s49,1,1,1,1,1,1,1,1,1
2026-12-07,s50,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-12-14,s01,1,1,1,1,1,1,1,1,1
2026-12-14,s02,1,1,1,1,1,1,1,1,1
2026-12-14,s03,1,1,1,1,1,1,1,1,1
2026-12-14,s04,1,1,1,1,1,1,1,1,1
2026-12-14,s05,1,1,1,1,1,1,1,1,1
2026-12-14,s06,1,1,1,1,1,1,1,1,1
2026-12-14,s07,1,1,1,1,1,1,1,1,1
2026-12-14,s08,1,1,1,1,1,1,1,1,1
2026-12-14,s09,1,1,1,1,1,1,1,1,1
2026-12-14,s10,1,1,1,1,1,1,1,1,1
2026-12-14,s11,1,1,1,1,1,1,1,1,1
2026-12-14,s12,1,1,1,1,1,1,1,1,1
2026-12-14,s13,1,1,1,1,1,1,-1,1,1
2026-12-14,s14,1,1,1,1,1,1,1,1,1
2026-12-14,s15,1,1,1,1,1,1,1,1,1
2026-12-14,s16,1,1,1,1,1,1,1,1,1
2026-12-14,s17,1,1,1,1,1,1,1,1,1
2026-12-14,s18,1,1,1,1,1,1,1,1,1
2026-12-14,s19,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-12-14,s20,1,1,1,1,1,1,1,1,1
2026-12-14,s21,1,1,1,1,1,1,1,1,1
2026-12-14,s22,1,1,1,1,1,1,1,1,1
2026-12-14,s23,1,1,1,1,1,1,1,1,1
2026-12-14,s24,1,1,1,1,1,1,1,1,1
2026-12-14,s25,1,1,1,1,1,1,1,1,1
2026-12-14,s26,1,1,1,1,1,1,1,1,1
2026-12-14,s27,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-12-14,s28,1,1,1,1,1,1,1,1,1
2026-12-14,s29,1,1,1,1,1,1,1,1,1
2026-12-14,s30,1,1,1,1,1,1,1,1,1
2026-12-14,s31,1,1,1,1,1,1,1,1,1
2026-12-14,s32,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-12-14,s33,1,1,1,1,1,1,1,1,1
2026-12-14,s34,1,1,1,1,1,1,1,1,1
2026-12-14,s35,1,1,1,1,1,1,1,1,1
2026-12-14,s36,1,1,1,1,1,1,1,1,1
2026-12-14,s37,1,-1,-1,-1,-1,-1,-1,-1,-1
2026-12-14,s38,1,1,1,1,1,1,1,1,1
2026-12-14,s39,1,1,1,1,1,1,1,1,1
2026-12-14,s40,1,1,1,1,1,1,1,1,1
2026-12-14,s41,1,1,1,1,1,1,1,1,1
2026-12-14,s42,1,1,1,1,1,1,1,1,1
2026-12-14,s43,1,1,1,1,1,1,1,1,1
2026-12-14,s44,1,0,1,1,1,1,1,1,1
2026-12-14,s45,1,1,1,1,1,1,1,1,1
2026-12-14,s46,1,1,1,1,1,1,1,1,1
2026-12-14,s47,1,1,1,1,1,1,1,1,1
2026-12-14,s48,1,1,1,1,1,1,1,1,1
2026-12-14,s49,1,1,1,1,1,1,1,1,1
2026-12-14,s50,1,-1,-1,-1,-1,-1,-1,-1,-1
```

---

## 11. Data quality notes (read before seeding)

These come from inspecting the workbook. Import the data as given in section 10. The app surfaces issues as warnings; it doesn't fix them silently.

1. **Two December rows were excluded.** The `DEC 26` sheet has blocks dated **2029-12-22** and **2030-12-29**. These are year typos for future weeks, and they are pre-filled with copied values. They are not imported.
2. **Weeks that look copied.** The weeks starting 2026-11-30, 2026-12-07 and 2026-12-14 are identical to the week starting 2026-11-02. The week starting 2026-11-23 is identical to 2026-11-09. They are imported as-is, but the History page should show the admin a one-time notice: "3 imported December weeks are identical to 2 Nov. Check them before reporting."
3. **Shared cabin and serial.** Namoo Border Post (s48), Vuvuu (s49) and Tagayili (s50) all have cabin no **40** and serial **230092**. The Sites page shows "same as Namoo Border Post" warnings.
4. **Missing serials.** Pagnatik (s19) has no serial. Hamile Border Post (s37) shows "NA" in the sheet, imported as null.
5. **Commands.** The sheet has 19 operational commands. The "Namoo" header cell only spanned 3 columns, but Vuvuu and Tagayili sit right after it, so all 5 belong to Namoo. Command names are whitespace-normalised ("Nadowli / Kaleo", "Sawla Tuna Kalba").
6. **Old % formulas are not reproduced.** The sheet computed `COUNTIF(G:BB,1)/48` for Terra 4D and `/45` for the other items, over a range that left out the last 2–3 site columns. The app calculates % working from the values actually set (section 5.2).
7. **Inspector.** Every site had "JAAJ" in "Inspected by". This is not imported (decision D5). Imported weeks show the inspector as "—".
8. **Status key per sheet.** NOV 26 used Working / Not Working / Repairs, and DEC 26 used Installed / Not Installed / Yet to be Installed. Imported weeks keep their sheet's key (`working` or `install`).
9. **QTY / TQTY.** DEC 26 had `QTY` = 1 for every item (not imported) and `TQTY` = 50 for Terra 4D and 45 for the rest (stored as `expectedQty`, for reference only).

---

## 12. Testing

### 12.1 Unit tests (Vitest)
- `weekStartOf`: Tue 2026-11-03 → Mon 2026-11-02; Sun 2026-12-20 → rejected; ISO week of 2026-12-21 = 52; 2026-12-28 = 53.
- `weekMonth`: week of 2026-11-30 → November (Monday rule).
- Value cycle: null → 1 → -1 → 0 → null.
- `% working` ignores not-set values; with nothing set it returns null ("–").
- Save transaction: cells with `null` delete entries, touched sites get the inspector name, SaveEvent counts are right, and 409 is returned on a stale `baseUpdatedAt`.
- Export: build a workbook for 2026-11-02..2026-11-27, read it back with ExcelJS, and check the values in 12.2.

### 12.2 Seed verification (run in seed.ts and as a test)

Per-week totals (50 sites × 9 items = 450 values; no blanks):

| week_start | count 1 | count -1 | count 0 |
|---|---|---|---|
| 2026-11-02 | 408 | 41 | 1 |
| 2026-11-09 | 407 | 42 | 1 |
| 2026-11-16 | 403 | 46 | 1 |
| 2026-11-23 | 407 | 42 | 1 |
| 2026-11-30 | 408 | 41 | 1 |
| 2026-12-07 | 408 | 41 | 1 |
| 2026-12-14 | 408 | 41 | 1 |

Faults in the week of 2026-11-02:
- s13 Pulimakom Point 2: `stl` = -1
- s19 Pagnatik, s27 Boagban, s32 Nantchamba, s37 Hamile Border Post, s50 Tagayili: every item **except `t4d`** = -1
- s44 Chache: `ecl` = 0

Expected % working for the week of 2026-11-02: `t4d` 100%, `ecl` 88%, `stl` 88%, every other item 90%. All equipment: 408/450 = 91%.

Week of 2026-11-16: s19, s27, s32, s37 and s50 have **all 9** items at -1 (including `t4d`).

"Keeps failing" as of the week of 2026-12-14: s13, s19, s27, s32, s37, s44, s50 (7 consecutive weeks each).

### 12.3 End-to-end (Playwright)
1. Signing in with a wrong password shows the error. The right password lands on the current week's Board.
2. Tap a square three times → it shows 0 (Repairs). Save → the pop-up appears. Submitting with an empty name shows the error. Entering a name saves, shows the toast, and the History week card shows the name.
3. "Copy last week" fills the board. Reloading without saving shows the leave-page warning.
4. On Report, choose November and download. The file has 3 sheets, and the Summary row for `ecl` in the first week shows 88%.
5. On Sites, editing a serial persists after reload. Adding a cabin makes it appear on the Board. Deactivating it hides it from the Board, but it stays in old exports.
6. At a 390×844 viewport, the tab bar is at the bottom, tiles are 2 per row, and the bottom sheet opens on tap.

---

## 13. Build phases

Finish each phase with passing tests and a short note in `PROGRESS.md`.

| Phase | Scope | Done when |
|---|---|---|
| 1. Foundation | Next.js app, Tailwind tokens, fonts, Prisma schema and migration, seed from section 10, verification checks | `npm run db:seed` passes 12.2 |
| 2. Auth | Login page, session cookie, middleware, logout, password-hash script, rate limit | Unauthenticated requests are redirected or get 401 |
| 3. Board | Week routing, header (ring, day strip, counts, key select), command cards, tiles, cycle, detail panel, toolbar, dirty tracking | Statuses can be entered for a week in the browser (not saved yet) |
| 4. Save | Save pop-up, validation, recent names, save API transaction, toast, 409 handling, leave-page warning | 12.3 flow 2 passes |
| 5. History | Week list with 50-square strips, inspectors, % working, keeps failing card, copied-weeks notice, delete week | Imported data shows correctly |
| 6. Report and export | Period chips, custom range, heat grid, faults table, ExcelJS export with all 4 sheets | 12.1 export test and 12.3 flow 4 pass |
| 7. Sites | Register editing, warnings, add/deactivate/reorder, commands, tile layout editor | 12.3 flow 5 passes |
| 8. Mobile and polish | Bottom tab bar, bottom sheet, 44 px targets, no-wrap audit, empty and loading states, error messages | 12.3 flow 6 passes; Lighthouse accessibility ≥ 90 |

---

## 14. Environment and running

```
DATABASE_URL="file:./dev.db"
ADMIN_USERNAME="admin"
ADMIN_PASSWORD_HASH="<output of npm run hash-password -- yourpassword>"
SESSION_SECRET="<32+ random chars>"
TZ="Africa/Accra"
```

Scripts: `dev`, `build`, `start`, `db:migrate`, `db:seed`, `db:reset` (drops, migrates and seeds), `hash-password`, `test`, `test:e2e`.

For deployment, any Node host works, using Postgres by setting `DATABASE_URL` (the schema has no SQLite-only types). Keep regular backups of the database: it is now the source of truth instead of the spreadsheet.

---

## 15. Final acceptance checklist
- [ ] Only the admin can reach any page or API besides `/login`.
- [ ] The 19 commands, 50 cabins, 9 items and 7 imported weeks match section 10 exactly (12.2 passes).
- [ ] No "Inspected by" field anywhere in the register. "JAAJ" appears nowhere.
- [ ] Every save requires an inspector name, and the name shows in History, the Faults sheet and the Grid's "Inspected by" row.
- [ ] Values are stored and exported as 1 / -1 / 0, with labels that follow each week's key.
- [ ] Weeks are Monday–Friday. Weekends can't be selected.
- [ ] Dark theme only. No wrapped titles, buttons or pills. Site names never cut to a few letters.
- [ ] The downloaded .xlsx opens in Excel and Google Sheets without repair prompts.
