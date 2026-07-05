/**
 * storageService.js
 * The single gateway to persistence that every engine/service calls.
 * Delegates the actual read/write to an adapter (see ./storage/localStorageAdapter.js) —
 * this file only knows the *domain shape* (attendance records, audit events),
 * not how they're physically stored.
 *
 * Swapping backends later (see docs/ARCHITECTURE.md) means changing the
 * `adapter` import below — every engine/service that calls StorageService
 * keeps working unchanged.
 */
import { localStorageAdapter as adapter } from "./storage/localStorageAdapter.js";
import { STORAGE_KEYS } from "../config/constants.js";

// Simple read-through cache for getRecords(). Invalidated on every write so
// callers never see stale data — this only saves repeated JSON.parse calls
// when several services read records within the same tick (e.g. the admin
// dashboard computing KPIs and table rows back-to-back).
let recordsCache = null;

export const StorageService = Object.freeze({
  // ---- Attendance records ----

  /** @returns {object[]} every attendance record ever saved (all employees, all dates). */
  getRecords() {
    if (recordsCache === null) {
      recordsCache = adapter.get(STORAGE_KEYS.ATTENDANCE_RECORDS) || [];
    }
    return recordsCache;
  },

  /**
   * Overwrites the full record set. Prefer addRecord/updateRecord for a
   * single change so two near-simultaneous writes don't clobber each other.
   * @param {object[]} records
   * @returns {boolean} whether the write succeeded.
   */
  saveRecords(records) {
    const success = adapter.set(STORAGE_KEYS.ATTENDANCE_RECORDS, records);
    recordsCache = success ? records : null; // invalidate on failure so the next read re-fetches from source
    return success;
  },

  /** @param {object} record @returns {boolean} */
  addRecord(record) {
    const records = this.getRecords();
    records.push(record);
    return this.saveRecords(records);
  },

  /**
   * Finds a record by employeeId + date and applies `patch` to it.
   * @param {string} employeeId
   * @param {string} date - YYYY-MM-DD
   * @param {object} patch
   * @returns {object|null} the updated record, or null if no match was found.
   */
  updateRecord(employeeId, date, patch) {
    const records = this.getRecords();
    const match = records.find((r) => r.employeeId === employeeId && r.date === date);
    if (!match) return null;
    Object.assign(match, patch);
    this.saveRecords(records);
    return match;
  },

  /** @param {string} employeeId @param {string} date @returns {object|null} */
  findRecord(employeeId, date) {
    return this.getRecords().find((r) => r.employeeId === employeeId && r.date === date) || null;
  },

  // ---- Audit log ----

  /** @returns {object[]} every audit event ever recorded, oldest first. */
  getAuditLog() {
    return adapter.get(STORAGE_KEYS.AUDIT_LOG) || [];
  },

  /**
   * Appends one audit event. Audit events are append-only — nothing in the
   * app ever edits or removes a past entry.
   * @param {object} event
   * @returns {boolean}
   */
  addAuditEvent(event) {
    const log = this.getAuditLog();
    log.push(event);
    return adapter.set(STORAGE_KEYS.AUDIT_LOG, log);
  },

  // ---- Employee → manager requests (leave, corrections, etc.) ----

  /** @returns {object[]} every request ever submitted, any status. */
  getRequests() {
    return adapter.get(STORAGE_KEYS.REQUESTS) || [];
  },

  /** @param {object[]} requests @returns {boolean} */
  saveRequests(requests) {
    return adapter.set(STORAGE_KEYS.REQUESTS, requests);
  },

  /** @param {object} request @returns {boolean} */
  addRequest(request) {
    const requests = this.getRequests();
    requests.push(request);
    return this.saveRequests(requests);
  },

  /**
   * @param {string} requestId
   * @param {object} patch
   * @returns {object|null} the updated request, or null if no match was found.
   */
  updateRequest(requestId, patch) {
    const requests = this.getRequests();
    const match = requests.find((r) => r.id === requestId);
    if (!match) return null;
    Object.assign(match, patch);
    this.saveRequests(requests);
    return match;
  },

  // ---- Employee roster ----

  /** @returns {object[]} the current roster, or [] if nothing has been saved yet (employeeService seeds it on first use). */
  getRoster() {
    return adapter.get(STORAGE_KEYS.ROSTER) || [];
  },

  /** @param {object[]} roster @returns {boolean} */
  saveRoster(roster) {
    return adapter.set(STORAGE_KEYS.ROSTER, roster);
  },

  // ---- Store closures (admin-declared: power cut, weather, etc.) ----

  /** @returns {object[]} every declared closure, any date, unordered. */
  getClosures() {
    return adapter.get(STORAGE_KEYS.CLOSURES) || [];
  },

  /** @param {object[]} closures @returns {boolean} */
  saveClosures(closures) {
    return adapter.set(STORAGE_KEYS.CLOSURES, closures);
  }
});
