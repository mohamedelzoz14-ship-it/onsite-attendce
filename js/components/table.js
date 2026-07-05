/**
 * table.js
 * Generic <tbody> renderer. Pages pass their data + a `rowTemplate(row) => html`
 * function; this component only handles the empty-state and the innerHTML swap,
 * so that logic isn't duplicated between the employee history table and the
 * admin attendance table.
 */

/**
 * @param {HTMLTableSectionElement} tbody
 * @param {Array} rows
 * @param {(row:any) => string} rowTemplate
 * @param {number} colSpan - number of columns, used for the empty-state row
 * @param {string} emptyMessage
 */
export function renderTable(tbody, rows, rowTemplate, colSpan, emptyMessage) {
  if (!rows || rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${colSpan}" style="text-align:center; color:var(--gray-500); padding:26px;">${emptyMessage}</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(rowTemplate).join("");
}
