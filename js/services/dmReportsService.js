/**
 * dmReportsService.js
 * Aggregation logic for the District Manager dashboard: org-wide KPI cards,
 * a per-store breakdown, 30-day trend series for the charts, and the
 * filterable live employee table.
 *
 * This is a NEW, separate service — it does not modify attendanceEngine.js,
 * shiftEngine.js, or reportsService.js. Where the existing ReportsService
 * already computes something correctly (today's KPIs, today's/all rows), this
 * service calls it and layers DM-specific concerns (store/shift filtering,
 * historical trends, per-store grouping) on top, rather than duplicating or
 * changing that logic.
 *
 * Current data scope, stated honestly: this pilot only has one real staffed
 * roster (HOME_STORE / EG222). Other configured stores (config/stores.js)
 * will show 0 employees until they have their own roster entries — the
 * per-store breakdown is correct today AND ready to scale once more stores
 * are staffed, without any code changes here.
 */
import { StorageService } from "./storageService.js";
import { ShiftEngine } from "./shiftEngine.js";
import { RequestService } from "./requestService.js";
import { EmployeeService } from "./employeeService.js";
import { ClosureService } from "./closureService.js";
import { ReportsService } from "./reportsService.js";
import { STORES, HOME_STORE } from "../config/stores.js";
import { ATTENDANCE_STATUS } from "../config/constants.js";
import { todayKey } from "../utils/dateUtils.js";

/** True if this employee is expected in today for any reason a chart/card cares about being ABLE to distinguish (off vs. leave vs. scheduled). */
function isDayOffToday(employeeId) {
  return ShiftEngine.isDayOff(employeeId, new Date());
}

export const DMReportsService = Object.freeze({
  /**
   * @returns {{totalEmployees:number, present:number, late:number, absent:number, off:number, onLeave:number}}
   * The six org-wide cards. `present`/`late`/`absent` reuse ReportsService's
   * already-correct today math; `off` and `onLeave` are computed here since
   * the store-manager dashboard only needed their combined exclusion, not
   * the individual counts.
   */
  getOverviewCards() {
    const today = todayKey();
    const roster = EmployeeService.getRoster();
    const activeRoster = EmployeeService.getActiveRoster();
    const base = ReportsService.getTodayKpis();

    let offCount = 0;
    let onLeaveCount = 0;
    activeRoster.forEach((emp) => {
      if (RequestService.hasApprovedLeaveFor(emp.id, today)) onLeaveCount += 1;
      else if (isDayOffToday(emp.id)) offCount += 1;
    });

    return {
      totalEmployees: roster.length,
      present: base.present,
      late: base.late,
      absent: base.absent,
      off: offCount,
      onLeave: onLeaveCount
    };
  },

  /**
   * @param {number} [days] - defaults to 30
   * @returns {{labels:string[], present:number[], late:number[], attendancePct:number[]}}
   * Daily series for the three charts. `attendancePct` is (present+late) /
   * scheduledThatDay * 100 — scheduling is evaluated against the CURRENT
   * roster/schedule for each historical day (a reasonable approximation;
   * this pilot doesn't retroactively reconstruct who was on the roster on
   * a past date). Real data will be sparse until the app has been in use
   * for a while — this is expected for a fresh pilot, not a bug.
   */
  getDailyTrend(days = 30) {
    const records = StorageService.getRecords();
    const roster = EmployeeService.getRoster();
    const labels = [];
    const present = [];
    const late = [];
    const attendancePct = [];

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = todayKey(d);
      const dayRecords = records.filter((r) => r.date === key);
      const presentCount = dayRecords.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
      const lateCount = dayRecords.filter((r) => r.status === ATTENDANCE_STATUS.LATE).length;

      const scheduledCount = roster.filter((emp) => {
        if (!EmployeeService.isActiveEmployee(emp.id, d)) return false;
        if (ClosureService.isStoreClosedOn(key)) return false;
        if (RequestService.hasApprovedLeaveFor(emp.id, key)) return false;
        return !ShiftEngine.isDayOff(emp.id, d);
      }).length;

      labels.push(key);
      present.push(presentCount);
      late.push(lateCount);
      attendancePct.push(scheduledCount > 0 ? Math.round(((presentCount + lateCount) / scheduledCount) * 100) : 0);
    }

    return { labels, present, late, attendancePct };
  },

  /**
   * @returns {{storeId:string, storeLabel:string, present:number, late:number, absent:number, off:number, employeeCount:number}[]}
   * One row per configured store (config/stores.js). `present`/`late` are
   * counted from TODAY's actual records grouped by which store they
   * happened at (this already works correctly for a covering employee —
   * see docs/BUSINESS_RULES.md → "Multi-store check-in"). `absent`/`off`/
   * `employeeCount` are only meaningful for a store that has a roster —
   * currently just HOME_STORE — other configured stores show 0 for those
   * until they have their own staff.
   */
  getStoresOverview() {
    const today = todayKey();
    const todayRecords = StorageService.getRecords().filter((r) => r.date === today);
    const roster = EmployeeService.getRoster();
    const activeRoster = EmployeeService.getActiveRoster();

    return STORES.map((store) => {
      const storeRecords = todayRecords.filter((r) => r.store === store.id);
      const present = storeRecords.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
      const late = storeRecords.filter((r) => r.status === ATTENDANCE_STATUS.LATE).length;

      const isStaffedHere = store.id === HOME_STORE.id;
      let absent = 0;
      let off = 0;
      if (isStaffedHere) {
        activeRoster.forEach((emp) => {
          const hasRecordToday = todayRecords.some((r) => r.employeeId === emp.id);
          if (RequestService.hasApprovedLeaveFor(emp.id, today)) return; // on leave, counted org-wide, not as absent/off here
          if (ClosureService.isStoreClosedOn(today)) return;
          if (isDayOffToday(emp.id)) { off += 1; return; }
          if (!hasRecordToday) absent += 1;
        });
      }

      return {
        storeId: store.id,
        storeLabel: store.label,
        present,
        late,
        absent,
        off,
        employeeCount: isStaffedHere ? roster.length : 0
      };
    });
  },

  /**
   * The live, filterable employee table. Reuses ReportsService.getFilteredRows()
   * for the base data (today's synthesized roster view, or full history) and
   * layers store/shift/search filtering on top — reportsService.js itself is
   * untouched.
   * @param {{date?:string, storeId?:string, employeeId?:string, shift?:string, search?:string}} filters
   * @returns {object[]}
   */
  getEmployeeTableRows(filters = {}) {
    const targetDate = filters.date || todayKey();
    const isToday = targetDate === todayKey();

    let rows = ReportsService.getFilteredRows({ date: isToday ? "today" : "all", employeeId: "all", status: "all" });
    if (!isToday) rows = rows.filter((r) => r.date === targetDate);

    if (filters.storeId && filters.storeId !== "all") {
      rows = rows.filter((r) => r.store === filters.storeId);
    }
    if (filters.employeeId && filters.employeeId !== "all") {
      rows = rows.filter((r) => r.employeeId === filters.employeeId);
    }
    if (filters.shift && filters.shift !== "all") {
      rows = rows.filter((r) => r.shift === filters.shift);
    }
    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      rows = rows.filter(
        (r) => r.employeeId.toLowerCase().includes(q) || (r.name || "").toLowerCase().includes(q)
      );
    }

    return rows;
  }
});
