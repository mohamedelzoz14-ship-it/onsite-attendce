# Architecture — Onsite Attendance System

This document covers what changed in the **hardening pass** (validation,
audit logging, notifications, error handling, caching, and the storage
adapter). For the original layered overview (Pages → Services → Storage) and
folder structure, see `README.md`. Nothing here changes the UI — this is
entirely an internal-quality pass.

## Layers, after hardening

```
Pages (DOM + orchestration only)
   ↓ calls
Validation Service  ←  Rules (pure functions, no imports outside /rules)
   ↓
Engines (Shift Engine, Attendance Engine) — orchestrate rules + storage + audit
   ↓
Storage Service  →  Storage Adapter (localStorage today, swappable later)
   ↓
Audit Service — append-only log of what happened, written via Storage Service
Notification Service — the copy for every code the above layers raise
```

The rule that makes this maintainable, stated once more because it's the
whole point: **pages never decide anything.** They call a service, get back
`{ ok, code }` or `{ valid, code }`, and render whatever `NotificationService`
says for that code. If you ever find yourself writing `if (minutesLate > 5)`
inside a page file, that's a sign the logic escaped its layer.

## The Rules layer (`/js/rules`)

`shiftRules.js` and `attendanceRules.js` are intentionally the most boring
files in the project: every function takes plain data in and returns a plain
boolean/number out. No imports of config, storage, or the DOM. That's what
makes them:

- Safe for both `shiftEngine.js` and `validationService.js` to depend on
  without any circular-import risk (engines never import each other).
- Trivially unit-testable in plain Node with zero mocking (see `unit_test.mjs`
  during development — removed from the final deliverable, but the pattern
  is: `import` the rule, call it, assert the return value).

## Validation Service (`services/validationService.js`)

Composes the rule files into two decisions: "can this employee check in
right now" and "can this employee check out right now." It takes already-
gathered facts as input (`{ isKnownEmployee, shift, todayRecord }`) rather
than reaching into storage itself — the caller (`attendanceEngine.js`)
gathers the facts, `validationService.js` only judges them. This keeps the
validation layer free of storage/config imports.

`employeePage.js` also calls `AttendanceEngine.validateCheckIn()` *before*
starting the location/GPS flow, so the app never asks for GPS permission on
a day off or a duplicate check-in — and `attendanceEngine.checkIn()` calls
the same validation again right before writing (defense in depth: the page
check is for UX, the engine check is what actually protects the data).

## Notification Service (`services/notificationService.js`)

Every string a person can see is a `{ type, message }` entry in one catalog,
keyed by a code from `config/constants.js` → `NOTIFICATION_CODES`. Pages
never write message text inline. A few messages are templated functions
(e.g. `LOCATION_TOO_FAR` needs the live distance in meters) — the catalog
entry is a function in that case, called with whatever `params` the caller
passes.

## Audit Service (`services/auditService.js`)

Append-only event log: `LOGIN`, `LOGOUT`, `CHECK_IN`, `CHECK_OUT`,
`ATTENDANCE_EDIT` (reserved for a future admin-edit feature), `ERROR`.
Every engine method that changes state, and every page's catch block, calls
`AuditService.log...()`. Nothing in the app currently *displays* the audit
log — it's there so the data exists once IT/HR need to answer "who did what,
and when," without having to add logging retroactively.

## Storage Adapter pattern (`services/storage/`)

`storageService.js` is the only file every engine talks to for persistence.
It in turn talks to `localStorageAdapter.js`, the only file that touches the
raw `localStorage` API. The adapter's contract is three functions:

```js
adapter.get(key)         // -> parsed value or null
adapter.set(key, value)  // -> boolean success
adapter.remove(key)      // -> boolean success
```

### Swapping the Storage Adapter for Supabase later

1. Create `services/storage/supabaseAdapter.js` implementing the same three
   functions. They'll need to become `async` (Supabase calls are network
   requests) — at that point `storageService.js`'s methods
   (`getRecords`, `saveRecords`, `addRecord`, `updateRecord`, `findRecord`,
   `getAuditLog`, `addAuditEvent`) become `async` too, and so do their
   callers in `attendanceEngine.js` and `reportsService.js`. This is the one
   place the sync→async change ripples — no rule, no page, no component
   needs to know persistence changed shape, only that they now `await` it.
2. Change one import line in `storageService.js`:
   `import { localStorageAdapter as adapter } from "./storage/localStorageAdapter.js"`
   becomes
   `import { supabaseAdapter as adapter } from "./storage/supabaseAdapter.js"`.
3. `config/users.js` and `config/shiftConfig.js`'s `WEEKLY_SCHEDULE` would
   also move from hardcoded mock objects to data fetched at load time — see
   `README.md` → "Future Backend Plan" for that part specifically.

### Read caching

`StorageService.getRecords()` caches its result in memory and invalidates
the cache on every write (`saveRecords`). This matters because a single
admin dashboard render calls `getRecords()` multiple times in the same tick
(once for KPIs, once for table rows) — without the cache that's the same
`JSON.parse` running twice for no reason. `ShiftEngine` similarly caches
`(employeeId, date) → shiftKey` lookups, since the weekly schedule is static
for the life of a page load.

## Error handling

Every engine method that can fail (`attendanceEngine.checkIn/checkOut`,
`locationService.verify`, `loginPage`'s submit handler, `employeePage`'s
check-in/out click handlers, `adminPage.render`) is wrapped in `try/catch`.
On failure: the error is logged via `AuditService.logError(context, error)`,
and the person sees a normal notification banner (`GENERIC_ERROR` or a more
specific code) — never a blank screen or a browser console error with no
on-screen explanation. `main.js` has one more layer above all of this: if
the app fails to even bootstrap (e.g. a required DOM node is missing), it
shows a plain-text fallback message instead of a silently blank page.

## Business Rules reference

See `docs/BUSINESS_RULES.md` for the full table of every attendance edge
case (duplicate check-in, checkout-before-checkin, missing checkout, day
off, invalid shift, early/late check-in, overtime, midnight-crossing
shifts, browser refresh, invalid employee ID, and the store's Thu/Fri
schedule change) mapped to the exact function that enforces it.
