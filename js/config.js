// ─────────────────────────────────────────────────────────────────────────────
//  Facts & settings. Edit freely; no logic lives here.
//  All copy (jokes, notes, commits, the finale message) lives in content.js.
// ─────────────────────────────────────────────────────────────────────────────

export const CONFIG = {
  // The reunion moment. Always computed from this UTC instant, never local time.
  TARGET_UTC: '2027-04-09T09:00:00Z',

  // The moment the plane "took off". The plane's position (and the % tracker) is
  // progress = (now - PLANE_START) / (TARGET - PLANE_START), clamped 0..1,
  // i.e. the share of the Dec 12 → Apr 9 wait that has passed.
  PLANE_START_UTC: '2026-12-12T00:00:00Z',

  // Which way the plane flies: '<italian city>->boulder' or 'boulder-><italian city>'.
  // The Italian end is ARC_DESTINATION below.
  PLANE_DIRECTION: 'florence->boulder',

  // TODO: names. While these still start with "TODO", the site shows a friendly
  // stand-in instead ("boyfriend" / "you"), so it never looks broken.
  HIS_NAME: 'Sam',
  HER_NAME: 'Lizzie',

  PLACES: {
    boulder: { label: 'Boulder, CO', lat: 40.015, lng: -105.2705, tz: 'America/Denver' },
    rome: { label: 'Rome', lat: 41.9028, lng: 12.4964, tz: 'Europe/Rome' },
    florence: { label: 'Florence', lat: 43.7696, lng: 11.2558, tz: 'Europe/Rome' },
  },

  // The Italian end of the flight arc ('rome' or 'florence'). Both cities still get pins.
  ARC_DESTINATION: 'florence',

  // Coming back: once she has scrolled to the finale, her browser remembers it
  // (on that device only), and later visits open straight on the finale.
  //   'always' → every later visit jumps to the finale
  //   'after'  → only once the countdown has hit zero (before that, the full journey again)
  //   'never'  → always start from the beginning
  // Testing: add ?fresh to the URL to forget the visit and start over.
  RETURN_TO_FINALE: 'always',
};

/** Returns `value`, or `fallback` while the value is still a "TODO…" placeholder. */
export function filled(value, fallback) {
  return typeof value === 'string' && value.trim() && !/^\s*TODO/i.test(value) ? value : fallback;
}

export const NAMES = {
  his: filled(CONFIG.HIS_NAME, 'boyfriend'),
  her: filled(CONFIG.HER_NAME, 'you'),
};
