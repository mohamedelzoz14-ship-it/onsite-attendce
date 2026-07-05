# Onsite — Attendance Prototype

A frontend-only attendance system for EG222 (San Stefano), built to replace
the paper attendance sheet. No visual changes were made in this refactor —
this is the same UI, rebuilt on a production-shaped architecture so a real
backend can be dropped in later without a rewrite.

## Running it

Browsers block ES modules loaded over `file://`. You need to serve the folder
over `http(s)`:

```bash
# Option A — Python's built-in server
cd onsite
python3 -m http.server 8080
# then open http://localhost:8080

# Option B — VS Code "Live Server" extension
# Option C — push the folder to GitHub Pages, exactly like your other tools
```

Demo logins: Employee `1001` or `1002` · Admin `9000` (any password works).

## Project Architecture

The app follows a layered architecture:

```
Pages (DOM + orchestration only)
   ↓ calls
Validation Service  ←  Rules (pure functions)
   ↓
Engines (Shift Engine, Attendance Engine)
   ↓
Storage Service  →  Storage Adapter (localStorage today, swappable later)
```

Plus two cross-cutting services every layer can call: **Notification
Service** (every user-facing message, one catalog) and **Audit Service**
(append-only log of logins, logouts, check-ins, check-outs, and errors).

**The rule that keeps this maintainable:** pages never compute anything —
they call a service and render what it returns. If you're tempted to write
an `if` statement about lateness, shifts, or attendance status inside a page
file, that logic belongs in `rules/shiftRules.js` or `rules/attendanceRules.js`
instead.

For the deeper technical writeup — how validation/audit/notifications fit
together, the storage adapter swap plan, and caching — see
**`docs/ARCHITECTURE.md`**. For every attendance edge case (duplicate
check-in, missing checkout, overtime, invalid shift, etc.) and exactly which
function enforces it, see **`docs/BUSINESS_RULES.md`**.

### The two engines

- **`services/shiftEngine.js`** — the Shift Engine. Answers "what shift is
  this employee on today, and were they late." Reads shift times and the
  weekly schedule from `config/shiftConfig.js` only, and delegates every rule
  decision to `rules/shiftRules.js`. Shift lookups are cached per employee/day.
- **`services/attendanceEngine.js`** — the Attendance Engine. Owns check-in,
  check-out, working hours, overtime, off-day validation, and missing-checkout
  detection — by calling `validationService.js` for the yes/no decisions and
  `auditService.js` to record what happened. Every method catches its own
  errors instead of throwing.

## Folder Structure

```
onsite/
├── index.html                 # Markup only — no inline styles or scripts
├── README.md
├── docs/
│   ├── ARCHITECTURE.md          # Validation/Audit/Notification/Storage-adapter deep dive
│   └── BUSINESS_RULES.md          # Every edge case, mapped to the function that handles it
├── css/
│   ├── variables.css           # Design tokens + global reset
│   ├── login.css                # Login screen
│   ├── shell.css                 # Sidebar, topbar, clock chip (shared)
│   ├── employee.css               # Check-in card, history table, stats
│   ├── admin.css                   # KPI cards, charts, filters
│   └── responsive.css               # Mobile/tablet breakpoints
├── js/
│   ├── main.js                 # Entry point — view routing, wires pages together
│   ├── config/
│   │   ├── constants.js         # Statuses, roles, shift types, audit events, notification codes
│   │   ├── stores.js               # Multi-store registry (coordinates, geofence radius per store)
│   │   ├── shiftConfig.js         # Shift times, weekly schedule
│   │   ├── holidays.js              # Store-wide public holiday calendar (informational, doesn't block check-in)
│   │   └── users.js                # Demo login accounts + SEED_ROSTER
│   ├── utils/
│   │   ├── dateUtils.js          # Pure date/time formatting helpers
│   │   └── domUtils.js             # byId/qs/qsa/on helpers
│   ├── rules/
│   │   ├── shiftRules.js          # Pure shift rules (late/early/overtime/day-off/valid-shift)
│   │   ├── attendanceRules.js       # Pure record rules (duplicate check-in, checkout order, etc.)
│   │   ├── requestRules.js            # Pure request rules (valid correction/leave, duplicate pending, etc.)
│   │   ├── employeeRules.js            # Pure roster rules (active/inactive, safe-to-delete)
│   │   └── closureRules.js              # Pure store-closure date validation
│   ├── services/
│   │   ├── storage/
│   │   │   └── localStorageAdapter.js   # ONLY file that touches raw localStorage
│   │   ├── storageService.js     # Public storage API (records + audit log + requests + roster), cached reads
│   │   ├── shiftEngine.js          # Shift Engine (see above) — caches shift lookups
│   │   ├── attendanceEngine.js      # Attendance Engine (see above)
│   │   ├── requestService.js         # Submit/approve/reject for corrections + planned leave
│   │   ├── employeeService.js          # Add/resign/transfer/reactivate/remove — the live roster
│   │   ├── closureService.js             # Declare/remove full store closures
│   │   ├── validationService.js      # Composes /rules into check-in/check-out verdicts
│   │   ├── notificationService.js      # Every user-facing message, one catalog
│   │   ├── auditService.js               # Append-only log: login/logout/check-in/out/requests/roster/errors
│   │   ├── locationService.js              # GPS geofencing + QR link validation
│   │   ├── authService.js                    # Login/logout + current session
│   │   ├── reportsService.js                   # Admin KPI + table aggregation
│   │   └── dmReportsService.js                    # District Manager aggregation (reads only, no engine changes)
│   ├── components/
│   │   ├── clock.js              # Live ticking clock
│   │   ├── sidebar.js             # Nav active-state wiring
│   │   ├── header.js               # Topbar greeting/date
│   │   ├── card.js                  # KPI + stat card setters
│   │   ├── badge.js                  # Status pill renderer
│   │   ├── table.js                   # Generic <tbody> renderer
│   │   ├── checkInButton.js            # Check-in button visual states
│   │   ├── notifications.js             # Reusable inline banner
│   │   ├── dialog.js                     # Generic confirm dialog (not yet wired to a flow)
│   │   ├── requestDialog.js               # Missed-checkout correction request form
│   │   ├── leaveDialog.js                  # Planned/sick/early-leave request form
│   │   ├── employeeDialogs.js               # Add employee / mark resigned-transferred forms
│   │   ├── closureDialog.js                  # Declare a store closure form
│   │   ├── charts.js                           # Chart.js wrapper (District Manager dashboard only)
│   │   └── exportExcel.js                       # SheetJS Excel export (District Manager dashboard only)
│   └── pages/
│       ├── loginPage.js          # Login form wiring
│       ├── employeePage.js        # Employee dashboard wiring
│       ├── adminPage.js            # Store Manager admin dashboard wiring
│       └── dmPage.js                # District Manager dashboard wiring
└── assets/                      # (empty — for icons/images if added later)
```

## Future Backend Plan

Everything currently reads/writes through **`storageService.js`**, which
itself delegates to **`services/storage/localStorageAdapter.js`**. That's
intentional: the adapter is the only seam that needs to change when a real
backend arrives — see `docs/ARCHITECTURE.md` → "Swapping the Storage Adapter"
for the exact steps.

**Planned path (matches earlier conversation):** Excel Online (the company's
existing attendance file) via **Power Automate** as the API layer, since
employees don't have individual Microsoft accounts.

1. Write `services/storage/supabaseAdapter.js` (or a Power-Automate-backed
   equivalent) implementing the same `get/set/remove` contract, then change
   one import line in `storageService.js`. No engine, rule, or page needs to
   change beyond `await`-ing calls that become asynchronous.
2. Replace `config/users.js` and `config/shiftConfig.js`'s `WEEKLY_SCHEDULE`
   with data pulled from the roster sheet at load time, instead of the
   hardcoded mock objects used in this pilot.
3. `authService.js` currently keeps the session in memory; once there's a
   real backend, this is where a token/session check would go.
4. Nothing in `rules/`, `shiftEngine.js`, `attendanceEngine.js`,
   `validationService.js`, `reportsService.js`, or any page/component needs
   to change — they only depend on the shapes `StorageService` already returns.

## What's new in this phase (Phase 1 — Requests)

Unlike the hardening pass above, this phase *does* add visible UI:
- A missed-checkout day shows a small **Fix** button that opens a correction request.
- A **Request leave** button lets an employee ask for planned time off, report
  sick leave (can be backdated), or ask to leave early today (before or
  after the fact) — one dialog, three types.
- The admin dashboard has a new **Pending Requests** panel (type-aware —
  shows all four request types) with Approve/Reject actions.
- The admin sidebar's **Employees** item is now a real screen (previously
  decorative) — add (with an optional future/past start date), mark
  resigned/transferred, reactivate, or remove people on the roster, with a
  confirm dialog before any deletion.
- A new **Overtime to confirm** panel lets the store manager mark recorded
  overtime as reviewed — a data-accuracy check, not a payroll decision;
  actual pay calculation stays entirely outside this app.
- A new **Store closures** panel lets the admin declare a date the store
  genuinely couldn't operate (power cut, weather) — unlike a holiday, this
  blocks check-in and excuses everyone without a record from "Absent."
- A new **Lateness patterns** panel flags anyone with repeated late arrivals
  this month — informational only, no automatic action.
- Public holidays no longer block check-in (an earlier version of this
  wrongly assumed "holiday = store closed"; most retail stays open on
  holidays) — they're now purely informational, flagged for holiday-pay
  reporting. Someone who genuinely isn't coming in on a holiday requests
  leave like any other day.

See `docs/BUSINESS_RULES.md` → "Request & Approval System" and "Employee
Lifecycle" for the full flows.

## What's new in this phase (Multi-store check-in)

The GPS geofence used to know about exactly one store (hardcoded). It now
checks a reading against every store in `config/stores.js` and reports
whichever one matched — solving "an employee is covering a shift at another
branch, where do they check in from?" without needing a manual store picker.
See `docs/BUSINESS_RULES.md` → "Multi-store check-in" for the full behavior
and its current scope (this is store *detection*, not yet a full separate
multi-branch deployment).

## What's new in this phase (District Manager Dashboard)

A new role (`district_manager`, demo login `8000`) with its own dashboard —
org-wide KPI cards, 30-day trend charts (Chart.js), a per-store breakdown,
a filterable/searchable live employee table, and Excel export (SheetJS).
Built entirely as new files; `attendanceEngine.js`, `shiftEngine.js`, and
`reportsService.js` were not modified — see `docs/BUSINESS_RULES.md` →
"District Manager Dashboard" for exactly how it reuses existing logic
instead of duplicating it, and its current one-store data scope.

## What stayed exactly the same

Per the brief, no UI or feature changed in this refactor, and no UI or
feature changed in the later hardening pass either — validation, the audit
log, notifications, caching, and the storage adapter are all internal-quality
work with zero visual difference:
- Check In / Check Out, live shift timer, GPS + QR verification
- Weekly per-employee shift schedule (Morning / Afternoon / Extended Thu-Fri / Off)
- Missing check-out auto-detection
- Employee history + monthly/weekly stats
- Admin KPIs, filters, and attendance table
