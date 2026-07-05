/**
 * users.js
 * Demo login accounts + the SEED roster.
 * In production this comes from the HR / roster system — see README.
 */
import { ROLES } from "./constants.js";
import { HOME_STORE } from "./stores.js";

// Accounts that can actually sign in to this prototype.
export const USERS = Object.freeze({
  "1001": { name: "Mohamed Abdelaziz", role: ROLES.EMPLOYEE,         store: HOME_STORE.label, initial: "M" },
  "1002": { name: "Sara El-Sayed",     role: ROLES.EMPLOYEE,         store: HOME_STORE.label, initial: "S" },
  "9000": { name: "Ehab Hussein",      role: ROLES.ADMIN,            store: HOME_STORE.label, initial: "E" },
  "8000": { name: "Amr Fathallah",     role: ROLES.DISTRICT_MANAGER, store: "All Stores",     initial: "A" }
});

/**
 * SEED_ROSTER only ever runs ONCE — the first time the app loads and
 * localStorage has no roster saved yet. From that point on,
 * services/employeeService.js (backed by storageService.js) is the real
 * source of truth: it's what add/resign/transfer/remove actually update.
 * Editing this array after the app has already run once has no effect —
 * see docs/BUSINESS_RULES.md → "Employee lifecycle".
 *
 * Only 1001 and 1002 can log in and generate real check-ins in this demo
 * (see USERS above); 1003–1005 exist so the admin dashboard has a realistic
 * multi-employee view, including one already-resigned example.
 *
 * startDate: null means "no join-date restriction" (they've always been on
 * the roster, as far as the app is concerned). endDate/endReason/transferredTo:
 * null means still active. A non-null endDate is that employee's last
 * active day on THIS store's roster.
 */
export const SEED_ROSTER = Object.freeze([
  { id: "1001", name: "Mohamed Abdelaziz", startDate: null, endDate: null, endReason: null, transferredTo: null },
  { id: "1002", name: "Sara El-Sayed", startDate: null, endDate: null, endReason: null, transferredTo: null },
  { id: "1003", name: "Youssef Nabil", startDate: null, endDate: null, endReason: null, transferredTo: null },
  { id: "1004", name: "Nourhan Fathy", startDate: null, endDate: null, endReason: null, transferredTo: null },
  { id: "1005", name: "Karim Adel", startDate: null, endDate: "2026-06-15", endReason: "resigned", transferredTo: null }
]);
