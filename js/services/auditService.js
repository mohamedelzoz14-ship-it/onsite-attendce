/**
 * auditService.js
 * Records a durable, append-only trail of what happened in the app: logins,
 * logouts, check-ins, check-outs, attendance edits, and errors. Every other
 * service calls AuditService.log(...) at the point an action succeeds or
 * fails — it never has to know *how* the log is stored (that's StorageService).
 */
import { StorageService } from "./storageService.js";
import { AUDIT_EVENTS } from "../config/constants.js";

let sequence = 0;

/**
 * @param {string} eventType - one of config/constants.js AUDIT_EVENTS
 * @param {object} [details] - event-specific payload, e.g. { employeeId, status }
 * @returns {object} the event that was recorded
 */
function record(eventType, details = {}) {
  sequence += 1;
  const event = {
    id: `${Date.now()}-${sequence}`,
    eventType,
    timestamp: new Date().toISOString(),
    ...details
  };
  StorageService.addAuditEvent(event);
  return event;
}

export const AuditService = Object.freeze({
  logLogin(employeeId, role) {
    return record(AUDIT_EVENTS.LOGIN, { employeeId, role });
  },

  logLogout(employeeId) {
    return record(AUDIT_EVENTS.LOGOUT, { employeeId });
  },

  logCheckIn(employeeId, record_) {
    return record(AUDIT_EVENTS.CHECK_IN, {
      employeeId,
      status: record_.status,
      shift: record_.shift,
      checkInTime: record_.checkInTime
    });
  },

  logCheckOut(employeeId, record_) {
    return record(AUDIT_EVENTS.CHECK_OUT, {
      employeeId,
      checkOutTime: record_.checkOutTime,
      totalHours: record_.totalHours,
      overtimeHours: record_.overtimeHours
    });
  },

  /** For future admin edits to a saved record (not wired to any UI yet). */
  logAttendanceEdit(employeeId, before, after) {
    return record(AUDIT_EVENTS.ATTENDANCE_EDIT, { employeeId, before, after });
  },

  logEmployeeAdded(employee, actingAdminId) {
    return record(AUDIT_EVENTS.EMPLOYEE_ADDED, { employeeId: employee.id, name: employee.name, actingAdminId });
  },

  logEmployeeRemoved(employee, actingAdminId) {
    return record(AUDIT_EVENTS.EMPLOYEE_REMOVED, { employeeId: employee.id, name: employee.name, actingAdminId });
  },

  logEmployeeStatusChanged(before, after, actingAdminId) {
    return record(AUDIT_EVENTS.EMPLOYEE_STATUS_CHANGED, {
      employeeId: after.id,
      before: { endDate: before.endDate, endReason: before.endReason, transferredTo: before.transferredTo },
      after: { endDate: after.endDate, endReason: after.endReason, transferredTo: after.transferredTo },
      actingAdminId
    });
  },

  /**
   * Records that a store manager reviewed and confirmed a day's overtime
   * hours are accurate. This is a data confirmation, not a payroll decision —
   * actual pay calculation and payment happen entirely outside this app.
   */
  logOvertimeConfirmed(employeeId, record_, actingAdminId) {
    return record(AUDIT_EVENTS.OVERTIME_CONFIRMED, {
      employeeId,
      date: record_.date,
      overtimeHours: record_.overtimeHours,
      actingAdminId
    });
  },

  logClosureAdded(closure, actingAdminId) {
    return record(AUDIT_EVENTS.CLOSURE_ADDED, { date: closure.date, reason: closure.reason, actingAdminId });
  },

  logClosureRemoved(closure, actingAdminId) {
    return record(AUDIT_EVENTS.CLOSURE_REMOVED, { date: closure.date, actingAdminId });
  },

  logRequestSubmitted(request) {
    return record(AUDIT_EVENTS.REQUEST_SUBMITTED, {
      requestId: request.id,
      employeeId: request.employeeId,
      type: request.type,
      targetDate: request.targetDate
    });
  },

  /**
   * @param {object} request - the request after its status was updated
   * @param {boolean} approved
   */
  logRequestReviewed(request, approved) {
    return record(approved ? AUDIT_EVENTS.REQUEST_APPROVED : AUDIT_EVENTS.REQUEST_REJECTED, {
      requestId: request.id,
      employeeId: request.employeeId,
      reviewedBy: request.reviewedBy
    });
  },

  /**
   * @param {string} context - which module/action failed, e.g. "employeePage.checkIn"
   * @param {Error|string} error
   */
  logError(context, error) {
    return record(AUDIT_EVENTS.ERROR, {
      context,
      message: error && error.message ? error.message : String(error)
    });
  },

  /** @returns {object[]} the full audit trail, oldest first. Not shown in any UI yet. */
  getLog() {
    return StorageService.getAuditLog();
  }
});
