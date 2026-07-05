/**
 * authService.js
 * Login/logout + "who's currently signed in" for this browser tab.
 * Session lives in memory only (a real backend would issue a token here —
 * see docs/ARCHITECTURE.md "Future Backend Plan"). Every login/logout is
 * recorded to the Audit Log.
 */
import { USERS } from "../config/users.js";
import { AuditService } from "./auditService.js";

let currentUserId = null;

export const AuthService = Object.freeze({
  /**
   * @param {string} employeeId
   * @returns {object|null} the matched user object, or null if the ID isn't recognized.
   */
  login(employeeId) {
    const user = USERS[employeeId];
    if (!user) return null;
    currentUserId = employeeId;
    AuditService.logLogin(employeeId, user.role);
    return user;
  },

  logout() {
    if (currentUserId) AuditService.logLogout(currentUserId);
    currentUserId = null;
  },

  /** @returns {string|null} */
  getCurrentUserId() {
    return currentUserId;
  },

  /** @returns {object|null} */
  getCurrentUser() {
    return currentUserId ? USERS[currentUserId] : null;
  }
});
