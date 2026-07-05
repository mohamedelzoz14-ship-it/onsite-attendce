/**
 * reportsService.js
 * Aggregation logic for the admin dashboard (KPIs + filtered table rows).
 * adminPage.js only renders what this service returns — it does no counting
 * or filtering of its own, keeping business logic out of the UI layer.
 *
 * The roster is read from EmployeeService (the live source of truth, not a
 * static config array) so a resign/transfer/remove takes effect immediately
 * everywhere KPIs and tables are computed.
 */
import { StorageService } from "./storageService.js";
import { ShiftEngine } from "./shiftEngine.js";
import { RequestService } from "./requestService.js";
import { EmployeeService } from "./employeeService.js";
import { ClosureService } from "./closureService.js";
import { HOME_STORE } from "../config/stores.js";
import { ATTENDANCE_STATUS, SHIFT_TYPES } from "../config/constants.js";
import { SHIFT_RULES } from "../config/shiftConfig.js";
import { todayKey } from "../utils/dateUtils.js";

/**
 * A roster employee counts as "not scheduled" today if: they've already
 * left this store (resigned/transferred, see EmployeeService), the store
 * is declared closed today (see ClosureService), it's their personal day
 * off, or they have approved leave for today. A public holiday does NOT
 * exempt anyone here — most retail stays open on holidays, so someone
 * who's scheduled to work today is still expected in, holiday or not.
 */
function isScheduledToday(employeeId) {
  const today = todayKey();
  if (!EmployeeService.isActiveEmployee(employeeId, new Date())) return false;
  if (ClosureService.isStoreClosedOn(today)) return false;
  if (RequestService.hasApprovedLeaveFor(employeeId, today)) return false;
  return !ShiftEngine.isDayOff(employeeId, new Date());
}

export const ReportsService = Object.freeze({
  /**
   * @returns {{present:number, late:number, absent:number, missingCheckout:number, scheduledCount:number}}
   * Today's KPI numbers: present, late, absent (active roster minus today's
   * records, excluding anyone off today for any reason), and the all-time
   * missing-checkout count.
   */
  getTodayKpis() {
    const today = todayKey();
    const roster = EmployeeService.getRoster();
    const records = StorageService.getRecords();
    const todayRecords = records.filter((r) => r.date === today);
    const scheduledToday = roster.filter((emp) => isScheduledToday(emp.id));

    return {
      present: todayRecords.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length,
      late: todayRecords.filter((r) => r.status === ATTENDANCE_STATUS.LATE).length,
      absent: Math.max(scheduledToday.length - todayRecords.length, 0),
      missingCheckout: records.filter((r) => r.status === ATTENDANCE_STATUS.MISSING_CHECKOUT).length,
      scheduledCount: scheduledToday.length
    };
  },

  /**
   * Builds the admin table rows for the given filters.
   * @param {{date:"today"|"all", employeeId:string, status:string}} filters
   * @returns {object[]} When `filters.date === "today"`, one row is synthesized
   * per ACTIVE roster employee (including absent/day-off/on-leave) so the
   * table always shows today's store, not just whoever has already punched in —
   * employees who've resigned/transferred out simply don't appear for "today"
   * (their historical records still show under the "all" date filter).
   */
  getFilteredRows(filters) {
    const today = todayKey();
    const records = StorageService.getRecords();
    let rows;

    if (filters.date === "today") {
      const todayRecords = records.filter((r) => r.date === today);
      rows = EmployeeService.getActiveRoster().map((emp) => {
        const existing = todayRecords.find((r) => r.employeeId === emp.id);
        if (existing) return existing;

        const shiftKey = ShiftEngine.getShiftKeyFor(emp.id, new Date());
        let status = ATTENDANCE_STATUS.ABSENT;
        if (RequestService.hasApprovedLeaveFor(emp.id, today)) status = ATTENDANCE_STATUS.ON_LEAVE;
        else if (ClosureService.isStoreClosedOn(today)) status = ATTENDANCE_STATUS.STORE_CLOSED;
        else if (shiftKey === SHIFT_TYPES.OFF) status = ATTENDANCE_STATUS.DAY_OFF;

        return {
          employeeId: emp.id,
          name: emp.name,
          store: HOME_STORE.id,
          date: today,
          shift: shiftKey,
          checkInTime: null,
          checkOutTime: null,
          totalHours: null,
          status
        };
      });
    } else {
      rows = records.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    }

    if (filters.employeeId && filters.employeeId !== "all") {
      rows = rows.filter((r) => r.employeeId === filters.employeeId);
    }
    if (filters.status && filters.status !== "all") {
      rows = rows.filter((r) => r.status === filters.status);
    }
    // filters.store is intentionally a no-op today (single-store pilot) — the
    // shape is kept so multi-store data can be filtered without touching adminPage.js.

    return rows;
  },

  /**
   * @returns {object[]} every record with overtime hours the store manager
   * hasn't confirmed yet, most recent first. This is a data-accuracy check,
   * not a payroll calculation — see docs/BUSINESS_RULES.md → "Overtime confirmation".
   */
  getUnconfirmedOvertime() {
    return StorageService.getRecords()
      .filter((r) => r.overtimeHours > 0 && !r.overtimeConfirmed)
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  },

  /**
   * @param {number} [thresholdCount] - defaults to SHIFT_RULES.latenessAlertThreshold
   * @returns {{employeeId:string, name:string, count:number, dates:string[]}[]}
   * Employees with at least `thresholdCount` late arrivals in the current
   * calendar month, most-late-first. Purely informational — no action is
   * taken automatically; it's a heads-up for the manager to follow up on.
   */
  getLatenessPatterns(thresholdCount = SHIFT_RULES.latenessAlertThreshold) {
    const monthPrefix = todayKey().slice(0, 7); // "YYYY-MM"
    const byEmployee = new Map();

    StorageService.getRecords()
      .filter((r) => r.status === ATTENDANCE_STATUS.LATE && r.date.startsWith(monthPrefix))
      .forEach((r) => {
        if (!byEmployee.has(r.employeeId)) {
          byEmployee.set(r.employeeId, { employeeId: r.employeeId, name: r.name, count: 0, dates: [] });
        }
        const entry = byEmployee.get(r.employeeId);
        entry.count += 1;
        entry.dates.push(r.date);
      });

    return Array.from(byEmployee.values())
      .filter((e) => e.count >= thresholdCount)
      .sort((a, b) => b.count - a.count);
  }
});
