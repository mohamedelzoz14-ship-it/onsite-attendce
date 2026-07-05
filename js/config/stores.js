/**
 * stores.js
 * The store registry. Every physical location the app can recognize a
 * check-in at lives here — locationService.js checks a GPS reading against
 * ALL of these (or one specific one, if a QR code names it) rather than a
 * single hardcoded location.
 *
 * EG222 has real coordinates (San Stefano Grand Plaza, Alexandria — still
 * mall-level; fine-tune with an on-site GPS reading for tighter accuracy).
 * EG107 is an ILLUSTRATIVE second example (Adidas @ Mall of Egypt, 6th of
 * October) so multi-store logic has something real to be tested against —
 * swap in your actual second branch's code/coordinates when you have them.
 *
 * HOME_STORE_ID is which store THIS deployment/roster belongs to — the
 * store whose manager logs in as admin, whose roster shows in the
 * Employees screen, etc. An employee checking in at a DIFFERENT store
 * (covering a shift elsewhere) still gets recognized correctly; see
 * docs/BUSINESS_RULES.md → "Multi-store check-in".
 */
export const HOME_STORE_ID = "EG222";

export const STORES = Object.freeze([
  { id: "EG222", label: "EG222 · San Stefano", lat: 31.24555, lng: 29.96669, radiusMeters: 150 },
  { id: "EG107", label: "EG107 · Mall of Egypt (example)", lat: 29.9719256, lng: 31.0177302, radiusMeters: 150 }
]);

/** @param {string} id @returns {object|null} */
export function getStoreById(id) {
  return STORES.find((s) => s.id === id) || null;
}

/** The store this deployment/roster is anchored to — used as the default label wherever a single "your store" context is shown. */
export const HOME_STORE = getStoreById(HOME_STORE_ID);
