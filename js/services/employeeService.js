/**
 * employeeService.js
 * Owns the live employee roster — add, remove (only if no history yet),
 * resign, transfer, reactivate. Unlike config/users.js's SEED_ROSTER (which
 * only seeds storage the very first time the app runs), this is the actual
 * source of truth from that point on. Every write goes through
 * StorageService and every action is recorded to the Audit Log.
 *
 * Like attendanceEngine.js and requestService.js, every public method that
 * changes state returns { ok, data, code } instead of throwing.
 */
import { StorageService } from "./storageService.js";
import { AuditService } from "./auditService.js";
import * as EmployeeRules from "../rules/employeeRules.js";
import { NOTIFICATION_CODES as CODE } from "../config/constants.js";
import { SEED_ROSTER } from "../config/users.js";
import { todayKey } from "../utils/dateUtils.js";

function result(ok, data, code) {
  return { ok, data: data || null, code: code || null };
}

/** Picks the next free numeric ID one above the current highest (falls back to 1000 if the roster is somehow empty). */
function computeNextId(roster) {
  const numericIds = roster.map((e) => parseInt(e.id, 10)).filter((n) => !Number.isNaN(n));
  const max = numericIds.length ? Math.max(...numericIds) : 1000;
  return String(max + 1);
}

export const EmployeeService = Object.freeze({
  /**
   * @returns {object[]} the full roster (active AND inactive employees) — the
   * inactive ones stay so their historical attendance can still be looked up.
   * Seeds storage from SEED_ROSTER the very first time this is called.
   */
  getRoster() {
    let roster = StorageService.getRoster();
    if (!roster || roster.length === 0) {
      roster = SEED_ROSTER.map((e) => ({ ...e }));
      StorageService.saveRoster(roster);
    }
    return roster;
  },

  /** @param {Date} [date] @returns {object[]} only employees active on this store's roster on `date`. */
  getActiveRoster(date = new Date()) {
    const key = todayKey(date);
    return this.getRoster().filter((emp) => EmployeeRules.isActiveOn(emp, key));
  },

  /**
   * @param {string} employeeId
   * @param {Date} [date]
   * @returns {boolean} false if the employee doesn't exist, hasn't reached
   * their join date yet, or had already left (resigned/transferred) as of `date`.
   */
  isActiveEmployee(employeeId, date = new Date()) {
    const employee = this.getRoster().find((e) => e.id === employeeId);
    if (!employee) return false;
    return EmployeeRules.isActiveOn(employee, todayKey(date));
  },

  /**
   * @param {string} name
   * @param {string} actingAdminId
   * @param {string} [startDate] - YYYY-MM-DD, when they join this roster.
   * Defaults to today (added = joining now). Set a future date to
   * pre-register someone before their actual first day — they won't count
   * toward "today" (present/absent/scheduled) until that date arrives.
   * @returns {{ok:boolean, data:object|null, code:string|null}}
   */
  addEmployee(name, actingAdminId, startDate) {
    try {
      if (!EmployeeRules.isValidName(name)) return result(false, null, CODE.EMPLOYEE_NAME_REQUIRED);
      const resolvedStartDate = startDate || todayKey();
      if (!EmployeeRules.isValidDate(resolvedStartDate)) return result(false, null, CODE.EMPLOYEE_DATE_INVALID);

      const roster = this.getRoster();
      const employee = {
        id: computeNextId(roster),
        name: name.trim(),
        startDate: resolvedStartDate,
        endDate: null,
        endReason: null,
        transferredTo: null
      };
      roster.push(employee);
      StorageService.saveRoster(roster);
      AuditService.logEmployeeAdded(employee, actingAdminId);
      return result(true, employee, CODE.EMPLOYEE_ADDED);
    } catch (error) {
      AuditService.logError("employeeService.addEmployee", error);
      return result(false, null, CODE.GENERIC_ERROR);
    }
  },

  /**
   * Hard-deletes an employee — only allowed with zero attendance history and
   * zero requests (a true undo of an accidental add). Anyone with real
   * history should be marked resigned/transferred instead via setEmployeeStatus.
   * @param {string} employeeId
   * @param {string} actingAdminId
   * @returns {{ok:boolean, data:object|null, code:string|null}}
   */
  removeEmployee(employeeId, actingAdminId) {
    try {
      const roster = this.getRoster();
      const employee = roster.find((e) => e.id === employeeId);
      if (!employee) return result(false, null, CODE.EMPLOYEE_NOT_FOUND);

      const hasHistory = StorageService.getRecords().some((r) => r.employeeId === employeeId);
      const hasRequests = StorageService.getRequests().some((r) => r.employeeId === employeeId);
      if (!EmployeeRules.canRemoveEmployee(hasHistory, hasRequests)) {
        return result(false, employee, CODE.EMPLOYEE_HAS_HISTORY);
      }

      StorageService.saveRoster(roster.filter((e) => e.id !== employeeId));
      AuditService.logEmployeeRemoved(employee, actingAdminId);
      return result(true, employee, CODE.EMPLOYEE_REMOVED);
    } catch (error) {
      AuditService.logError("employeeService.removeEmployee", error);
      return result(false, null, CODE.GENERIC_ERROR);
    }
  },

  /**
   * Marks an employee resigned or transferred, effective `statusChange.endDate`.
   * This never touches their past attendance records — it only affects
   * whether they show up in "today" going forward (see reportsService.js).
   * @param {string} employeeId
   * @param {{endDate:string, endReason:"resigned"|"transferred", transferredTo?:string}} statusChange
   * @param {string} actingAdminId
   * @returns {{ok:boolean, data:object|null, code:string|null}}
   */
  setEmployeeStatus(employeeId, statusChange, actingAdminId) {
    try {
      const roster = this.getRoster();
      const employee = roster.find((e) => e.id === employeeId);
      if (!employee) return result(false, null, CODE.EMPLOYEE_NOT_FOUND);
      if (!EmployeeRules.isValidDate(statusChange.endDate)) {
        return result(false, employee, CODE.EMPLOYEE_DATE_INVALID);
      }

      const before = { ...employee };
      employee.endDate = statusChange.endDate;
      employee.endReason = statusChange.endReason;
      employee.transferredTo = statusChange.transferredTo || null;

      StorageService.saveRoster(roster);
      AuditService.logEmployeeStatusChanged(before, employee, actingAdminId);
      return result(true, employee, CODE.EMPLOYEE_STATUS_UPDATED);
    } catch (error) {
      AuditService.logError("employeeService.setEmployeeStatus", error);
      return result(false, null, CODE.GENERIC_ERROR);
    }
  },

  /**
   * Clears a resignation/transfer — the employee is active again (e.g. the
   * status was set by mistake, or they came back).
   * @param {string} employeeId
   * @param {string} actingAdminId
   * @returns {{ok:boolean, data:object|null, code:string|null}}
   */
  reactivateEmployee(employeeId, actingAdminId) {
    try {
      const roster = this.getRoster();
      const employee = roster.find((e) => e.id === employeeId);
      if (!employee) return result(false, null, CODE.EMPLOYEE_NOT_FOUND);

      const before = { ...employee };
      employee.endDate = null;
      employee.endReason = null;
      employee.transferredTo = null;

      StorageService.saveRoster(roster);
      AuditService.logEmployeeStatusChanged(before, employee, actingAdminId);
      return result(true, employee, CODE.EMPLOYEE_STATUS_UPDATED);
    } catch (error) {
      AuditService.logError("employeeService.reactivateEmployee", error);
      return result(false, null, CODE.GENERIC_ERROR);
    }
  }
});
