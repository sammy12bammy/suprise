// Low-precision astronomy. Good to well under a degree, which is plenty for
// shading a purple globe and guessing whether someone is asleep.
// No three.js imports so it can be unit-tested in Node.

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

export const SYNODIC_MONTH_DAYS = 29.530588853;
// A known new moon: 2000-01-06 18:14 UTC.
export const NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
const DAY_MS = 86400000;
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);

const wrap360 = (x) => ((x % 360) + 360) % 360;
const wrap180 = (x) => wrap360(x + 180) - 180;

/**
 * Sun position (USNO-style approximation).
 * Returns the subsolar point (where the sun is straight overhead) in degrees.
 */
export function sunPosition(ms) {
  const d = (ms - J2000_MS) / DAY_MS;
  const g = wrap360(357.529 + 0.98560028 * d); // mean anomaly
  const q = wrap360(280.459 + 0.98564736 * d); // mean longitude
  const L = wrap360(q + 1.915 * Math.sin(g * D2R) + 0.02 * Math.sin(2 * g * D2R)); // ecliptic longitude
  const e = 23.439 - 0.00000036 * d; // obliquity
  const ra = Math.atan2(Math.cos(e * D2R) * Math.sin(L * D2R), Math.cos(L * D2R)) * R2D;
  const decl = Math.asin(Math.sin(e * D2R) * Math.sin(L * D2R)) * R2D;
  const gmstDeg = wrap360((18.697374558 + 24.06570982441908 * d) * 15);
  return { lat: decl, lng: wrap180(ra - gmstDeg), decl, ra: wrap360(ra), gmstDeg };
}

/** Sun altitude above the horizon in degrees for an observer at lat/lng. */
export function sunAltitude(ms, lat, lng) {
  const s = sunPosition(ms);
  const p1 = lat * D2R;
  const p2 = s.lat * D2R;
  const dl = (lng - s.lng) * D2R;
  const sinAlt = Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(dl);
  return Math.asin(Math.max(-1, Math.min(1, sinAlt))) * R2D;
}

const PHASES = [
  { name: 'New Moon', emoji: 'new' },
  { name: 'Waxing Crescent', emoji: 'waxing-crescent' },
  { name: 'First Quarter', emoji: 'first-quarter' },
  { name: 'Waxing Gibbous', emoji: 'waxing-gibbous' },
  { name: 'Full Moon', emoji: 'full' },
  { name: 'Waning Gibbous', emoji: 'waning-gibbous' },
  { name: 'Last Quarter', emoji: 'last-quarter' },
  { name: 'Waning Crescent', emoji: 'waning-crescent' },
];

/**
 * Moon phase from the mean synodic month.
 * fraction: 0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter.
 * illumination: lit fraction of the disc, (1 - cos(2π·fraction)) / 2.
 */
export function moonPhase(ms) {
  const days = (ms - NEW_MOON_EPOCH_MS) / DAY_MS;
  const age = ((days % SYNODIC_MONTH_DAYS) + SYNODIC_MONTH_DAYS) % SYNODIC_MONTH_DAYS;
  const fraction = age / SYNODIC_MONTH_DAYS;
  const illumination = (1 - Math.cos(2 * Math.PI * fraction)) / 2;
  const index = Math.floor(fraction * 8 + 0.5) % 8;
  return {
    age,
    fraction,
    illumination,
    waxing: fraction < 0.5,
    name: PHASES[index].name,
    key: PHASES[index].emoji,
  };
}
