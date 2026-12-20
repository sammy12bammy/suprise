// The one source of "now" for the whole site, plus the derived timeline.
//
// Dev-only: append ?now=2027-04-09T08:59:50Z to the URL to fake the current
// instant. Time keeps ticking forward from there, so you can watch the zero
// crossing live. Not advertised on the page (see README).

import { CONFIG } from '../config.js';
import { haversineKm } from './geo.js';

const DAY = 86400000;
const HOUR = 3600000;
const MINUTE = 60000;

let offsetMs = 0;
export let nowOverridden = false;
try {
  const raw = new URLSearchParams(location.search).get('now');
  if (raw) {
    const t = Date.parse(raw);
    if (Number.isFinite(t)) {
      offsetMs = t - Date.now();
      nowOverridden = true;
    }
  }
} catch {
  /* no location (e.g. Node) */
}

export function now() {
  return Date.now() + offsetMs;
}

export const TARGET_MS = Date.parse(CONFIG.TARGET_UTC);
export const PLANE_START_MS = Date.parse(CONFIG.PLANE_START_UTC);

export function remainingMs(t = now()) {
  return Math.max(0, TARGET_MS - t);
}

/** Split milliseconds into whole d/h/m/s, flooring the seconds (so it hits 0 exactly at the target). */
export function breakdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000) * 1000);
  return {
    days: Math.floor(total / DAY),
    hours: Math.floor((total % DAY) / HOUR),
    minutes: Math.floor((total % HOUR) / MINUTE),
    seconds: Math.floor((total % MINUTE) / 1000),
  };
}

/** 0..1 fraction of the wait that has elapsed (drives the plane). */
export function planeProgress(t = now()) {
  const span = TARGET_MS - PLANE_START_MS;
  if (!(span > 0)) return t >= TARGET_MS ? 1 : 0;
  return Math.min(1, Math.max(0, (t - PLANE_START_MS) / span));
}

export const TOTAL_DAYS = Math.round((TARGET_MS - PLANE_START_MS) / DAY);

// ── Route ───────────────────────────────────────────────────────────────────
const dest = CONFIG.PLACES[CONFIG.ARC_DESTINATION] ? CONFIG.ARC_DESTINATION : 'rome';
const outbound = !/^\s*(rome|florence|italy)/i.test(CONFIG.PLANE_DIRECTION || '');

/** The flight: from/to place ids, in the direction the plane flies. */
export const ROUTE = {
  from: outbound ? 'boulder' : dest,
  to: outbound ? dest : 'boulder',
  italy: dest,
};
ROUTE.totalKm = haversineKm(CONFIG.PLACES[ROUTE.from], CONFIG.PLACES[ROUTE.to]);
