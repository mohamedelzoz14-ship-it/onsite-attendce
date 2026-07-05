/**
 * header.js
 * Sets the topbar greeting + date subtitle. Shared shape for the employee
 * header ("Good morning, Mohamed") and the admin header ("Store overview").
 */
import { greeting, formatLongDate } from "../utils/dateUtils.js";

/**
 * @param {object} ctx
 * @param {HTMLElement} ctx.titleEl
 * @param {HTMLElement} ctx.subEl
 * @param {string} ctx.firstName
 * @param {string} ctx.storeLabel
 * @param {string} [ctx.holidayLabel] - if today is a public holiday, appended as a small reminder
 */
export function renderEmployeeHeader({ titleEl, subEl, firstName, storeLabel, holidayLabel }) {
  titleEl.textContent = `${greeting()}, ${firstName}`;
  subEl.textContent = `${formatLongDate()} · ${storeLabel}${holidayLabel ? " · 🎉 " + holidayLabel : ""}`;
}

/**
 * @param {object} ctx
 * @param {HTMLElement} ctx.subEl
 * @param {string} ctx.storeLabel
 * @param {string} [ctx.holidayLabel]
 */
export function renderAdminHeader({ subEl, storeLabel, holidayLabel }) {
  subEl.textContent = `${formatLongDate()} · ${storeLabel}${holidayLabel ? " · 🎉 " + holidayLabel : ""}`;
}
