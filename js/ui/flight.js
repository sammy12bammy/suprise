// The flight tracker (last section): % of the way there + a progress track.
// Uses the same `progress` value that positions the 3D plane, so they always agree.
// Any element that isn't on the page (km to go, status, footnote) is simply skipped.

import { CONFIG } from '../config.js';
import { FLIGHT } from '../content.js';
import { ROUTE, PLANE_START_MS, TARGET_MS } from '../lib/time.js';
import { fmt, fmtInt, globalVars, kmToMiles } from '../lib/format.js';
import { on } from '../lib/events.js';

function setText(el, s) {
  if (el && el.textContent !== s) el.textContent = s;
}

export function statusFor(progress) {
  if (progress >= 1) return FLIGHT.landedStatus;
  if (progress <= 0) return FLIGHT.status[0].text;
  const s = FLIGHT.status.find((x) => x.upTo > 0 && progress < x.upTo) || FLIGHT.status[FLIGHT.status.length - 1];
  return s.text;
}

export function initFlight() {
  const pct = document.getElementById('flight-pct');
  const togo = document.getElementById('flight-togo');
  const status = document.getElementById('flight-status');
  const fill = document.getElementById('flight-fill');
  const icon = document.getElementById('flight-icon');
  const foot = document.getElementById('flight-foot');
  const from = document.getElementById('flight-from');
  const to = document.getElementById('flight-to');
  const short = (id) => CONFIG.PLACES[id].label.replace(/,.*$/, '');
  setText(from, short(ROUTE.from));
  setText(to, short(ROUTE.to));
  setText(foot, fmt(FLIGHT.footnote, globalVars()));
  // "Left Boulder Dec 12 · lands in Boulder Apr 9" (text from FLIGHT.dates; dates as seen in Rome).
  const md = new Intl.DateTimeFormat('en-US', { timeZone: CONFIG.PLACES.rome.tz, month: 'short', day: 'numeric' });
  setText(
    document.getElementById('flight-dates'),
    fmt(FLIGHT.dates, { from: short(ROUTE.from), to: short(ROUTE.to), start: md.format(PLANE_START_MS), end: md.format(TARGET_MS) }),
  );

  let lastPct = -1;
  on('tick', ({ progress }) => {
    // Floor, so it never claims 100.0% before the plane has actually landed.
    const p = Math.floor(progress * 1000) / 10;
    const km = ROUTE.totalKm * (1 - progress);
    const key = km < 1 ? Math.round(km * 1000) : p; // metres matter at the very end
    if (key === lastPct && progress < 1) return;
    lastPct = key;
    if (progress >= 1) {
      setText(pct, FLIGHT.landedPct);
      setText(togo, FLIGHT.landedToGo);
    } else {
      setText(pct, fmt(FLIGHT.pct, { pct: p.toFixed(1) }));
      setText(
        togo,
        km < 1
          ? fmt(FLIGHT.toGoClose, { m: fmtInt(km * 1000), ft: fmtInt(km * 3280.84) })
          : fmt(FLIGHT.toGo, { km: fmtInt(km), mi: fmtInt(kmToMiles(km)) }),
      );
    }
    setText(status, statusFor(progress));
    const w = `${(progress * 100).toFixed(2)}%`;
    if (fill) fill.style.width = w;
    if (icon) icon.style.left = w;
  });
}
