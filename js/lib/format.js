// String templating + time-zone formatting. All time-zone math goes through
// Intl.DateTimeFormat; offsets are never hardcoded.

import { CONFIG, NAMES } from '../config.js';
import { TARGET_MS, ROUTE, TOTAL_DAYS, now, remainingMs } from './time.js';
import { KM_PER_MILE } from './geo.js';

const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
export const fmtInt = (n) => nf0.format(Math.round(n));

/** Replace {key} with vars[key]; unknown keys are left as-is so typos are visible. */
export function fmt(template, vars = {}) {
  if (template == null) return '';
  return String(template).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

const cache = new Map();
function dtf(locale, opts) {
  const key = locale + JSON.stringify(opts);
  if (!cache.has(key)) cache.set(key, new Intl.DateTimeFormat(locale, opts));
  return cache.get(key);
}

/** Wall-clock time in a zone. Rome gets 24h (as Romans do), Boulder gets AM/PM. */
export function clockTime(tz, ms, { seconds = false } = {}) {
  const european = tz.startsWith('Europe/');
  return dtf(european ? 'en-GB' : 'en-US', {
    timeZone: tz,
    hour: european ? '2-digit' : 'numeric',
    minute: '2-digit',
    ...(seconds ? { second: '2-digit' } : {}),
    hour12: !european,
  }).format(ms);
}

export function dayLabel(tz, ms) {
  return dtf('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' }).format(ms);
}

export function localHour(tz, ms) {
  const parts = dtf('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).formatToParts(ms);
  return Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24;
}

/** Offset of a zone from UTC in minutes at a given instant (DST-aware). */
export function tzOffsetMinutes(tz, ms) {
  const f = dtf('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return Math.round((asUTC - Math.floor(ms / 1000) * 1000) / 60000);
}

export function hoursBetweenZones(tzAhead, tzBehind, ms) {
  const h = (tzOffsetMinutes(tzAhead, ms) - tzOffsetMinutes(tzBehind, ms)) / 60;
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
}

export function prettyTargetDate() {
  // The date as Rome sees it (the reunion is in Italy-time daylight).
  return dtf('en-US', { timeZone: CONFIG.PLACES.rome.tz, month: 'long', day: 'numeric', year: 'numeric' }).format(TARGET_MS);
}

export function kmToMiles(km) {
  return km / KM_PER_MILE;
}

/** Variables available to every template in content.js. */
export function globalVars(t = now()) {
  const rome = CONFIG.PLACES.rome.tz;
  const boulder = CONFIG.PLACES.boulder.tz;
  return {
    his: NAMES.his,
    her: NAMES.her,
    days: fmtInt(Math.ceil(remainingMs(t) / 86400000)),
    totalDays: fmtInt(TOTAL_DAYS),
    kmRough: fmtInt(Math.round(ROUTE.totalKm / 500) * 500) + '-ish',
    totalKm: fmtInt(ROUTE.totalKm),
    date: prettyTargetDate(),
    romeTime: clockTime(rome, TARGET_MS),
    boulderTime: clockTime(boulder, TARGET_MS),
    diff: hoursBetweenZones(rome, boulder, t),
  };
}
