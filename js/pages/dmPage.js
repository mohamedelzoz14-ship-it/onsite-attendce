/**
 * dmPage.js
 * Wires the District Manager dashboard. Like adminPage.js and employeePage.js,
 * this file only handles DOM + orchestration — every number on screen comes
 * from dmReportsService.js, which itself only reads from the existing
 * services (never modifies attendanceEngine.js, shiftEngine.js, or
 * reportsService.js).
 */
import { DMReportsService } from "../services/dmReportsService.js";
import { EmployeeService } from "../services/employeeService.js";
import { AuditService } from "../services/auditService.js";
import { SHIFTS } from "../config/shiftConfig.js";
import { STORES } from "../config/stores.js";
import { formatTime, formatShortDate, todayKey } from "../utils/dateUtils.js";
import { pillHtml } from "../components/badge.js";
import { renderTable } from "../components/table.js";
import { renderAdminHeader } from "../components/header.js";
import { renderLineChart, renderBarChart } from "../components/charts.js";
import { exportRowsToExcel } from "../components/exportExcel.js";
import { byId, on, qsa } from "../utils/domUtils.js";

export function initDMPage() {
  const filters = {
    date: byId("dmFilterDate"),
    store: byId("dmFilterStore"),
    employee: byId("dmFilterEmployee"),
    shift: byId("dmFilterShift")
  };
  const searchInput = byId("dmSearchInput");

  /** Populates the store and shift filter dropdowns once from config — these don't change at runtime. */
  function populateStaticFilters() {
    STORES.forEach((store) => {
      const opt = document.createElement("option");
      opt.value = store.id;
      opt.textContent = store.label;
      filters.store.appendChild(opt);
    });
    Object.entries(SHIFTS).forEach(([key, shift]) => {
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = shift.label;
      filters.shift.appendChild(opt);
    });
  }

  /** Rebuilds the date filter's last-30-days options and the employee filter from the live roster. */
  function populateDynamicFilters() {
    const currentDate = filters.date.value;
    filters.date.innerHTML = "";
    for (let i = 0; i < 30; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = todayKey(d);
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = i === 0 ? `Today (${formatShortDate(key)})` : formatShortDate(key);
      filters.date.appendChild(opt);
    }
    if ([...filters.date.options].some((o) => o.value === currentDate)) filters.date.value = currentDate;

    const currentEmployee = filters.employee.value;
    filters.employee.innerHTML = '<option value="all">All employees</option>';
    EmployeeService.getRoster().forEach((emp) => {
      const opt = document.createElement("option");
      opt.value = emp.id;
      opt.textContent = emp.endDate ? `${emp.name} (${emp.endReason})` : emp.name;
      filters.employee.appendChild(opt);
    });
    if ([...filters.employee.options].some((o) => o.value === currentEmployee)) filters.employee.value = currentEmployee;
  }

  function renderCards() {
    try {
      const cards = DMReportsService.getOverviewCards();
      byId("dmTotalEmployees").textContent = cards.totalEmployees;
      byId("dmPresent").textContent = cards.present;
      byId("dmLate").textContent = cards.late;
      byId("dmAbsent").textContent = cards.absent;
      byId("dmOff").textContent = cards.off;
      byId("dmOnLeave").textContent = cards.onLeave;
    } catch (error) {
      AuditService.logError("dmPage.renderCards", error);
    }
  }

  function renderCharts() {
    try {
      const trend = DMReportsService.getDailyTrend(30);
      const chartLabels = trend.labels.map((key) => formatShortDate(key));

      renderLineChart("dmChartAttendance", chartLabels, [
        { label: "Present", data: trend.present, color: "#0A0A0A" },
        { label: "Late", data: trend.late, color: "#9A6700" }
      ]);
      renderBarChart("dmChartLate", chartLabels, trend.late, "#9A6700");
      renderLineChart("dmChartPercentage", chartLabels, [
        { label: "Attendance %", data: trend.attendancePct, color: "#1B7A3D" }
      ]);
    } catch (error) {
      AuditService.logError("dmPage.renderCharts", error);
    }
  }

  function renderStoresOverview() {
    try {
      const stores = DMReportsService.getStoresOverview();
      const grid = byId("dmStoresGrid");
      grid.innerHTML = stores
        .map(
          (s) => `
        <div class="store-overview-card">
          <div class="store-name">${s.storeLabel}</div>
          <div class="store-count">${s.employeeCount} employee${s.employeeCount === 1 ? "" : "s"}</div>
          <div class="stat-row"><span class="stat-label">Present</span><span class="stat-value present">${s.present}</span></div>
          <div class="stat-row"><span class="stat-label">Late</span><span class="stat-value late">${s.late}</span></div>
          <div class="stat-row"><span class="stat-label">Absent</span><span class="stat-value absent">${s.absent}</span></div>
          <div class="stat-row"><span class="stat-label">Off</span><span class="stat-value">${s.off}</span></div>
        </div>`
        )
        .join("");
    } catch (error) {
      AuditService.logError("dmPage.renderStoresOverview", error);
    }
  }

  function getCurrentFilters() {
    return {
      date: filters.date.value,
      storeId: filters.store.value,
      employeeId: filters.employee.value,
      shift: filters.shift.value,
      search: searchInput.value
    };
  }

  function renderTableRows() {
    try {
      const rows = DMReportsService.getEmployeeTableRows(getCurrentFilters());
      renderTable(
        byId("dmTableBody"),
        rows,
        (r) => `<tr>
          <td class="strong">${r.employeeId}</td>
          <td>${r.name}</td>
          <td>${r.store}</td>
          <td>${r.shift ? SHIFTS[r.shift].label : "—"}</td>
          <td>${pillHtml(r.status)}</td>
          <td>${formatTime(r.checkInTime)}</td>
          <td>${formatTime(r.checkOutTime)}</td>
          <td>${r.totalHours != null ? r.totalHours + " hrs" : "—"}</td>
        </tr>`,
        8,
        "No attendance records match these filters."
      );
    } catch (error) {
      AuditService.logError("dmPage.renderTableRows", error);
    }
  }

  function renderAll() {
    renderCards();
    renderCharts();
    renderStoresOverview();
    renderTableRows();
  }

  function handleExport() {
    try {
      const rows = DMReportsService.getEmployeeTableRows(getCurrentFilters());
      const dateLabel = getCurrentFilters().date || todayKey();
      exportRowsToExcel(rows, `onsite-attendance-${dateLabel}.xlsx`);
    } catch (error) {
      AuditService.logError("dmPage.handleExport", error);
    }
  }

  populateStaticFilters();

  qsa("select", document).forEach((sel) => {
    if (Object.values(filters).includes(sel)) on(sel, "change", renderTableRows);
  });
  on(searchInput, "input", renderTableRows);
  on(byId("dmExportBtn"), "click", handleExport);

  return {
    mount(user) {
      byId("dmName").textContent = user.name;
      byId("dmAvatar").textContent = user.initial;
      renderAdminHeader({ subEl: byId("dmDateSub"), storeLabel: user.store });
      populateDynamicFilters();
      renderAll();
    },
    refresh: renderAll
  };
}
