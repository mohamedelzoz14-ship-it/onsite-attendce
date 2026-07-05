/**
 * adminPage.js
 * Wires the admin dashboard: KPIs/filters/table, the Pending Requests panel,
 * and the Employees management section. All business logic lives in the
 * services (reportsService, requestService, employeeService) — this file
 * only reads clicks/filter values and renders whatever those services return.
 */
import { ReportsService } from "../services/reportsService.js";
import { RequestService } from "../services/requestService.js";
import { EmployeeService } from "../services/employeeService.js";
import { AttendanceEngine } from "../services/attendanceEngine.js";
import { ClosureService } from "../services/closureService.js";
import { ShiftEngine } from "../services/shiftEngine.js";
import { NotificationService } from "../services/notificationService.js";
import { AuditService } from "../services/auditService.js";
import { SHIFTS } from "../config/shiftConfig.js";
import { HOME_STORE, getStoreById } from "../config/stores.js";
import { NOTIFICATION_CODES as CODE, NOTIFICATION_TYPES as TYPE, REQUEST_TYPES, REQUEST_TYPE_LABELS } from "../config/constants.js";
import { formatTime, formatShortDate, todayKey } from "../utils/dateUtils.js";
import { pillHtml } from "../components/badge.js";
import { renderTable } from "../components/table.js";
import { renderKpiCards } from "../components/card.js";
import { renderAdminHeader } from "../components/header.js";
import { openAddEmployeeDialog, openEmployeeStatusDialog } from "../components/employeeDialogs.js";
import { openClosureDialog } from "../components/closureDialog.js";
import { confirmDialog } from "../components/dialog.js";
import { byId, on, qsa, escapeHtml } from "../utils/domUtils.js";

/** Maps a NotificationService severity to the admin note's CSS state classes (shared with employeePage's location-note). */
function bannerStateFor(type) {
  if (type === TYPE.SUCCESS) return "ok";
  if (type === TYPE.ERROR || type === TYPE.WARNING) return "error";
  return "checking";
}

/** Renders the employment-status pill for the Employees table — distinct from the per-day attendance status pills. */
function employeeStatusPillHtml(emp) {
  if (emp.startDate && emp.startDate > todayKey()) {
    return `<span class="pill leave"><span class="dot"></span>Starts ${formatShortDate(emp.startDate)}</span>`;
  }
  if (!emp.endDate) return `<span class="pill present"><span class="dot"></span>Active</span>`;
  if (emp.endReason === "transferred") {
    return `<span class="pill leave"><span class="dot"></span>Transferred to ${escapeHtml(emp.transferredTo || "another store")} · ${formatShortDate(emp.endDate)}</span>`;
  }
  return `<span class="pill absent"><span class="dot"></span>Resigned · ${formatShortDate(emp.endDate)}</span>`;
}

/** A small inline flag next to the status pill when a record includes an early departure. */
function earlyLeaveTagHtml(r) {
  if (!r.earlyLeave) return "";
  const color = r.earlyLeaveAuthorized ? "var(--gray-500)" : "var(--amber)";
  const label = r.earlyLeaveAuthorized ? "Left early (approved)" : "Left early (unauthorized)";
  return ` <span style="font-size:11px; font-weight:600; color:${color};">· ${label}</span>`;
}

export function initAdminPage() {
  const filters = {
    store: byId("filterStore"),
    date: byId("filterDate"),
    employee: byId("filterEmployee"),
    status: byId("filterStatus")
  };

  const adminNoteEl = byId("adminRequestNote");
  const adminNoteTextEl = byId("adminRequestNoteText");
  let noteHideTimer = null;

  /** Shows a transient success/error banner above the pending-requests table, auto-hiding after a few seconds. */
  function flashNote(code) {
    const { type, message } = NotificationService.get(code);
    adminNoteEl.className = "location-note " + bannerStateFor(type);
    adminNoteEl.style.display = "flex";
    adminNoteTextEl.textContent = message;
    clearTimeout(noteHideTimer);
    noteHideTimer = setTimeout(() => { adminNoteEl.style.display = "none"; }, 4000);
  }

  const employeesNoteEl = byId("employeesNote");
  const employeesNoteTextEl = byId("employeesNoteText");
  let employeesNoteHideTimer = null;

  /** Same pattern as flashNote(), for the Employees section (separate element so the two sections don't fight over one banner). */
  function flashEmployeesNote(code) {
    const { type, message } = NotificationService.get(code);
    employeesNoteEl.className = "location-note " + bannerStateFor(type);
    employeesNoteEl.style.display = "flex";
    employeesNoteTextEl.textContent = message;
    clearTimeout(employeesNoteHideTimer);
    employeesNoteHideTimer = setTimeout(() => { employeesNoteEl.style.display = "none"; }, 4000);
  }

  let adminId = null;

  /** Rebuilds the employee filter dropdown from the live roster — called on mount and after any roster change. */
  function populateEmployeeFilter() {
    const currentValue = filters.employee.value;
    filters.employee.innerHTML = '<option value="all">All employees</option>';
    EmployeeService.getRoster().forEach((emp) => {
      const opt = document.createElement("option");
      opt.value = emp.id;
      opt.textContent = emp.endDate ? `${emp.name} (${emp.endReason})` : emp.name;
      filters.employee.appendChild(opt);
    });
    // Preserve the admin's current filter selection if that employee still exists.
    if ([...filters.employee.options].some((o) => o.value === currentValue)) {
      filters.employee.value = currentValue;
    }
  }

  /** Renders the type-specific "Details" cell for a pending request. */
  function describeRequest(r) {
    if (r.type === REQUEST_TYPES.MISSED_CHECKOUT_CORRECTION) {
      return `Check-out: <strong>${formatTime(r.payload.proposedCheckOutTime)}</strong>`;
    }
    if (r.type === REQUEST_TYPES.PLANNED_LEAVE) {
      return "Full day off requested";
    }
    if (r.type === REQUEST_TYPES.SICK_LEAVE) {
      return "Sick day reported";
    }
    if (r.type === REQUEST_TYPES.EARLY_LEAVE) {
      return r.payload.expectedTime ? `Leaving around <strong>${r.payload.expectedTime}</strong>` : "Leaving early — no time given";
    }
    return "—";
  }

  function renderPendingRequests() {
    try {
      const pending = RequestService.getPendingRequests();
      byId("pendingRequestsCount").textContent = `${pending.length} pending`;

      renderTable(
        byId("pendingRequestsBody"),
        pending,
        (r) => `<tr>
          <td class="strong">${escapeHtml(r.employeeName)}</td>
          <td>${REQUEST_TYPE_LABELS[r.type] || r.type}</td>
          <td>${formatShortDate(r.targetDate)}</td>
          <td>${describeRequest(r)}</td>
          <td class="reason-cell">${escapeHtml(r.reason) || "—"}</td>
          <td>${formatShortDate(r.requestedAt.slice(0, 10))}</td>
          <td>
            <button class="btn-mini approve" data-approve="${r.id}">Approve</button>
            <button class="btn-mini reject" data-reject="${r.id}">Reject</button>
          </td>
        </tr>`,
        7,
        NotificationService.get(CODE.NO_PENDING_REQUESTS).message
      );
    } catch (error) {
      AuditService.logError("adminPage.renderPendingRequests", error);
    }
  }

  function renderOvertimePanel() {
    try {
      const unconfirmed = ReportsService.getUnconfirmedOvertime();
      byId("overtimeCount").textContent = `${unconfirmed.length} to review`;

      renderTable(
        byId("overtimeTableBody"),
        unconfirmed,
        (r) => `<tr>
          <td class="strong">${escapeHtml(r.name)}</td>
          <td>${formatShortDate(r.date)}</td>
          <td>${r.overtimeHours} hrs</td>
          <td>${r.totalHours} hrs</td>
          <td><button class="btn-mini approve" data-confirm-overtime="${r.employeeId}" data-confirm-date="${r.date}">Confirm</button></td>
        </tr>`,
        5,
        "No overtime waiting on confirmation."
      );
    } catch (error) {
      AuditService.logError("adminPage.renderOvertimePanel", error);
    }
  }

  function renderLatenessPanel() {
    try {
      const patterns = ReportsService.getLatenessPatterns();
      byId("latenessCount").textContent = `${patterns.length} flagged`;

      renderTable(
        byId("latenessTableBody"),
        patterns,
        (p) => `<tr>
          <td class="strong">${escapeHtml(p.name)}</td>
          <td>${p.count}</td>
          <td class="reason-cell">${p.dates.map(formatShortDate).join(", ")}</td>
        </tr>`,
        3,
        "No repeated lateness this month."
      );
    } catch (error) {
      AuditService.logError("adminPage.renderLatenessPanel", error);
    }
  }

  function renderClosuresPanel() {
    try {
      const closures = ClosureService.getClosures();

      renderTable(
        byId("closuresTableBody"),
        closures,
        (c) => `<tr>
          <td class="strong">${formatShortDate(c.date)}</td>
          <td class="reason-cell">${escapeHtml(c.reason) || "—"}</td>
          <td>${formatShortDate(c.addedAt.slice(0, 10))}</td>
          <td><button class="link-btn" data-remove-closure="${c.date}">Remove</button></td>
        </tr>`,
        4,
        "No closures recorded."
      );
    } catch (error) {
      AuditService.logError("adminPage.renderClosuresPanel", error);
    }
  }

  function render() {
    try {
      renderKpiCards(ReportsService.getTodayKpis());

      const rows = ReportsService.getFilteredRows({
        date: filters.date.value,
        employeeId: filters.employee.value,
        status: filters.status.value
      });

      renderTable(
        byId("adminTableBody"),
        rows,
        (r) => {
          const dateCell = filters.date.value === "today" ? "Today" : formatShortDate(r.date);
          const shiftLabel = r.shift ? SHIFTS[r.shift].label : "—";
          const store = getStoreById(r.store);
          const isAway = r.store && r.store !== HOME_STORE.id;
          const storeCell = isAway
            ? `<span class="store-cell" title="Covering — not their home store" style="color:var(--amber); font-weight:600;">🔄 ${store ? store.label : r.store}</span>`
            : `<span class="store-cell"><span class="store-dot"></span>${r.store}</span>`;
          return `<tr><td class="strong">${r.name}</td>
            <td>${storeCell}</td>
            <td>${shiftLabel}</td>
            <td>${dateCell}</td>
            <td>${formatTime(r.checkInTime)}</td>
            <td>${formatTime(r.checkOutTime)}</td>
            <td>${pillHtml(r.status)}${earlyLeaveTagHtml(r)}</td></tr>`;
        },
        7,
        NotificationService.get(CODE.NO_RECORDS_ADMIN).message
      );
    } catch (error) {
      AuditService.logError("adminPage.render", error);
      renderTable(byId("adminTableBody"), [], () => "", 7, NotificationService.get(CODE.GENERIC_ERROR).message);
    }
  }

  function renderEmployeesSection() {
    try {
      const roster = EmployeeService.getRoster();
      renderTable(
        byId("employeesTableBody"),
        roster,
        (emp) => `<tr>
          <td class="strong">${escapeHtml(emp.name)}</td>
          <td>${emp.id}</td>
          <td>${employeeStatusPillHtml(emp)}</td>
          <td>
            ${emp.endDate
              ? `<button class="btn-mini approve" data-reactivate="${emp.id}">Reactivate</button>`
              : `<button class="btn-mini reject" data-mark-left="${emp.id}">Mark left</button>`}
            <button class="link-btn" data-remove="${emp.id}">Remove</button>
          </td>
        </tr>`,
        4,
        "No employees yet."
      );
    } catch (error) {
      AuditService.logError("adminPage.renderEmployeesSection", error);
    }
  }

  function renderAll() {
    renderPendingRequests();
    renderOvertimePanel();
    renderLatenessPanel();
    renderClosuresPanel();
    render();
    renderEmployeesSection();
  }

  // ---- Pending requests: approve / reject ----

  function handleApprove(requestId) {
    try {
      const result = RequestService.approveRequest(requestId, adminId);
      flashNote(result.code);
      if (result.ok) renderAll(); // KPIs/table change too: the record just left "missing"
    } catch (error) {
      AuditService.logError("adminPage.handleApprove", error);
      flashNote(CODE.GENERIC_ERROR);
    }
  }

  function handleReject(requestId) {
    try {
      const result = RequestService.rejectRequest(requestId, adminId);
      flashNote(result.code);
      if (result.ok) renderPendingRequests();
    } catch (error) {
      AuditService.logError("adminPage.handleReject", error);
      flashNote(CODE.GENERIC_ERROR);
    }
  }

  on(byId("pendingRequestsBody"), "click", (e) => {
    const approveBtn = e.target.closest("[data-approve]");
    const rejectBtn = e.target.closest("[data-reject]");
    if (approveBtn) handleApprove(approveBtn.dataset.approve);
    else if (rejectBtn) handleReject(rejectBtn.dataset.reject);
  });

  function handleConfirmOvertime(employeeId, date) {
    try {
      const res = AttendanceEngine.confirmOvertime(employeeId, date, adminId);
      flashNote(res.code);
      if (res.ok) renderOvertimePanel();
    } catch (error) {
      AuditService.logError("adminPage.handleConfirmOvertime", error);
      flashNote(CODE.GENERIC_ERROR);
    }
  }

  on(byId("overtimeTableBody"), "click", (e) => {
    const btn = e.target.closest("[data-confirm-overtime]");
    if (btn) handleConfirmOvertime(btn.dataset.confirmOvertime, btn.dataset.confirmDate);
  });

  async function handleAddClosure() {
    try {
      const form = await openClosureDialog();
      if (!form) return;
      const res = ClosureService.addClosure(form.date, form.reason, adminId);
      flashNote(res.code);
      if (res.ok) renderAll(); // affects KPIs/table too — everyone on that date is excused
    } catch (error) {
      AuditService.logError("adminPage.handleAddClosure", error);
      flashNote(CODE.GENERIC_ERROR);
    }
  }

  function handleRemoveClosure(date) {
    try {
      const res = ClosureService.removeClosure(date, adminId);
      flashNote(res.code);
      if (res.ok) renderAll();
    } catch (error) {
      AuditService.logError("adminPage.handleRemoveClosure", error);
      flashNote(CODE.GENERIC_ERROR);
    }
  }

  on(byId("addClosureBtn"), "click", handleAddClosure);
  on(byId("closuresTableBody"), "click", (e) => {
    const btn = e.target.closest("[data-remove-closure]");
    if (btn) handleRemoveClosure(btn.dataset.removeClosure);
  });

  // ---- Employees: add / mark left / reactivate / remove ----

  async function handleAddEmployee() {
    try {
      const form = await openAddEmployeeDialog();
      if (!form) return;
      const res = EmployeeService.addEmployee(form.name, adminId, form.startDate);
      flashEmployeesNote(res.code);
      if (res.ok) {
        renderEmployeesSection();
        populateEmployeeFilter();
        render();
      }
    } catch (error) {
      AuditService.logError("adminPage.handleAddEmployee", error);
      flashEmployeesNote(CODE.GENERIC_ERROR);
    }
  }

  async function handleMarkLeft(employeeId) {
    try {
      const employee = EmployeeService.getRoster().find((e) => e.id === employeeId);
      if (!employee) return;
      const form = await openEmployeeStatusDialog(employee);
      if (!form) return;
      const res = EmployeeService.setEmployeeStatus(employeeId, form, adminId);
      flashEmployeesNote(res.code);
      if (res.ok) {
        renderEmployeesSection();
        populateEmployeeFilter();
        renderAll(); // this employee may now be excluded from today's KPIs/table
      }
    } catch (error) {
      AuditService.logError("adminPage.handleMarkLeft", error);
      flashEmployeesNote(CODE.GENERIC_ERROR);
    }
  }

  function handleReactivate(employeeId) {
    try {
      const res = EmployeeService.reactivateEmployee(employeeId, adminId);
      flashEmployeesNote(res.code);
      if (res.ok) {
        renderEmployeesSection();
        populateEmployeeFilter();
        renderAll();
      }
    } catch (error) {
      AuditService.logError("adminPage.handleReactivate", error);
      flashEmployeesNote(CODE.GENERIC_ERROR);
    }
  }

  async function handleRemove(employeeId) {
    try {
      const employee = EmployeeService.getRoster().find((e) => e.id === employeeId);
      if (!employee) return;
      const confirmed = await confirmDialog(
        `Remove ${employee.name}?`,
        "This permanently deletes them from the roster and can't be undone. Only possible if they have no attendance history yet.",
        "Remove",
        "Cancel"
      );
      if (!confirmed) return;

      const res = EmployeeService.removeEmployee(employeeId, adminId);
      flashEmployeesNote(res.code);
      if (res.ok) {
        renderEmployeesSection();
        populateEmployeeFilter();
        renderAll();
      }
    } catch (error) {
      AuditService.logError("adminPage.handleRemove", error);
      flashEmployeesNote(CODE.GENERIC_ERROR);
    }
  }

  on(byId("addEmployeeBtn"), "click", handleAddEmployee);

  on(byId("employeesTableBody"), "click", (e) => {
    const markLeftBtn = e.target.closest("[data-mark-left]");
    const reactivateBtn = e.target.closest("[data-reactivate]");
    const removeBtn = e.target.closest("[data-remove]");
    if (markLeftBtn) handleMarkLeft(markLeftBtn.dataset.markLeft);
    else if (reactivateBtn) handleReactivate(reactivateBtn.dataset.reactivate);
    else if (removeBtn) handleRemove(removeBtn.dataset.remove);
  });

  // ---- Section switching: Dashboard vs Employees (the other nav items stay cosmetic for now) ----

  function showAdminSection(name) {
    byId("adminSection-dashboard").style.display = name === "employees" ? "none" : "block";
    byId("adminSection-employees").style.display = name === "employees" ? "block" : "none";
  }

  qsa("[data-admin-nav]").forEach((btn) => {
    on(btn, "click", () => showAdminSection(btn.dataset.adminNav === "employees" ? "employees" : "dashboard"));
  });

  // ---- Filters ----

  qsa("select", document).forEach((sel) => {
    if (Object.values(filters).includes(sel)) on(sel, "change", render);
  });

  return {
    mount(user, id) {
      adminId = id;
      renderAdminHeader({
        subEl: byId("adminDateSub"),
        storeLabel: user.store,
        holidayLabel: (ShiftEngine.getHolidayFor(new Date()) || {}).label
      });
      showAdminSection("dashboard");
      populateEmployeeFilter();
      renderAll();
    },
    refresh: renderAll
  };
}
