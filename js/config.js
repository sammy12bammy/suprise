// ─────────────────────────────────────────────────────────────────────────────
//  Facts & settings. Edit freely; no logic lives here.
//  All copy (jokes, notes, commits, the finale message) lives in content.js.
// ─────────────────────────────────────────────────────────────────────────────

export const CONFIG = {
  // The reunion moment. Always computed from this UTC instant, never local time.
  TARGET_UTC: '2027-04-09T09:00:00Z',

  // TODO: the moment the plane "takes off" (the day the countdown starts).
  // Plane progress = (now - PLANE_START) / (TARGET - PLANE_START), clamped 0..1.
  PLANE_START_UTC: '2026-12-20T00:00:00Z',

  // TODO: which way the plane flies. 'boulder->rome' or 'rome->boulder'.
  // ("rome" here means whichever Italian city ARC_DESTINATION points at.)
  PLANE_DIRECTION: 'rome->boulder',

  // TODO: names. While these still start with "TODO", the site shows a friendly
  // stand-in instead ("boyfriend" / "you"), so it never looks broken.
  HIS_NAME: 'Sam',
  HER_NAME: 'Lizzie',

  PLACES: {
    boulder: { label: 'Boulder, CO', lat: 40.015, lng: -105.2705, tz: 'America/Denver' },
    rome: { label: 'Rome', lat: 41.9028, lng: 12.4964, tz: 'Europe/Rome' },
    florence: { label: 'Florence', lat: 43.7696, lng: 11.2558, tz: 'Europe/Rome' },
  },

  // Which Italian city the arc lands on. Both cities still get pins.
  ARC_DESTINATION: 'rome',
};

/** Returns `value`, or `fallback` while the value is still a "TODO…" placeholder. */
export function filled(value, fallback) {
  return typeof value === 'string' && value.trim() && !/^\s*TODO/i.test(value) ? value : fallback;
}

export const NAMES = {
  his: filled(CONFIG.HIS_NAME, 'boyfriend'),
  her: filled(CONFIG.HER_NAME, 'you'),
};
