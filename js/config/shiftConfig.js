/**
 * shiftConfig.js
 * The ONLY place shift times and the weekly schedule are defined.
 * shiftEngine.js reads from here — it never hardcodes a time itself.
 * Store locations live separately in config/stores.js.
 *
 * In production, WEEKLY_SCHEDULE would be fetched from the roster / Excel
 * source instead of being hardcoded — see README "Future Backend Plan".
 */
import { SHIFT_TYPES } from "./constants.js";

// Start/end are minutes-from-midnight. `end` can exceed 24*60 (e.g. a shift past midnight).
export const SHIFTS = Object.freeze({
  [SHIFT_TYPES.MORNING]:   { label: "Morning",             start: 9 * 60,  end: 18 * 60 }, // 9:00 AM – 6:00 PM
  [SHIFT_TYPES.AFTERNOON]: { label: "Afternoon",           start: 14 * 60, end: 23 * 60 }, // 2:00 PM – 11:00 PM
  [SHIFT_TYPES.EXTENDED]:  { label: "Extended (Thu/Fri)",  start: 15 * 60, end: 24 * 60 }, // 3:00 PM – 12:00 AM
  [SHIFT_TYPES.OFF]:       { label: "Day off",             start: null,    end: null }
});

export const SHIFT_RULES = Object.freeze({
  lateGraceMinutes: 5, // minutes past shift start before status becomes "late"
  latenessAlertThreshold: 3 // late arrivals within the current month before the admin dashboard flags a pattern
});

// Weekly schedule per employee — index 0 = Sunday ... 6 = Saturday.
// Mock data for the EG222 pilot only.
export const WEEKLY_SCHEDULE = Object.freeze({
  "1001": ["morning", "morning", "afternoon", "afternoon", "extended", "extended", "morning"],
  "1002": ["afternoon", "off", "morning", "morning", "extended", "extended", "morning"],
  "1003": ["morning", "afternoon", "off", "morning", "extended", "extended", "afternoon"],
  "1004": ["off", "morning", "morning", "afternoon", "extended", "extended", "off"],
  "1005": ["afternoon", "morning", "afternoon", "off", "extended", "extended", "afternoon"]
});
