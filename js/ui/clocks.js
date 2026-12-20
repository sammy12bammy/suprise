// Two live clocks (Boulder + Rome), the time difference, and the moon caption.
// Time zones come from Intl with each place's IANA zone; nothing is hardcoded.

import { CONFIG } from '../config.js';
import { MOON } from '../content.js';
import { ROUTE } from '../lib/time.js';
import { clockTime, dayLabel, fmt, globalVars, localHour } from '../lib/format.js';
import { moonPhase, sunAltitude } from '../lib/astro.js';
import { on } from '../lib/events.js';

const SUN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="#fde68a" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2" fill="#fde68a"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>';
const MOON_ICON =
  '<svg viewBox="0 0 24 24"><path d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1z" fill="#ddd6fe"/></svg>';

function setText(el, s) {
  if (el && el.textContent !== s) el.textContent = s;
}

/** SVG path for the lit part of the moon (r = 46), waxing lit on the right (northern hemisphere view). */
export function moonPath(fraction, r = 46) {
  const k = Math.cos(2 * Math.PI * fraction);
  const rx = Math.abs(k) * r;
  const crescent = k > 0;
  const d = `M0,${-r} A${r},${r} 0 0 1 0,${r} A${rx.toFixed(2)},${r} 0 0 ${crescent ? 0 : 1} 0,${-r}Z`;
  return { d, mirror: fraction >= 0.5 };
}

export function initClocks() {
  const cards = [...document.querySelectorAll('.clock[data-place]')].map((el) => {
    const id = el.dataset.place === 'rome' ? ROUTE.italy : el.dataset.place;
    const place = CONFIG.PLACES[id];
    const who = el.dataset.place === 'boulder' ? MOON.meLabel : MOON.youLabel;
    el.querySelector('.clock__who').textContent = `${who} · ${place.label}`;
    return {
      place,
      time: el.querySelector('.clock__time'),
      date: el.querySelector('.clock__date'),
      icon: el.querySelector('.clock__icon'),
      status: el.querySelector('.clock__status'),
      isDay: null,
    };
  });
  const diff = document.getElementById('clocks-diff');
  const phaseEl = document.getElementById('moon-phase');
  const nerdEl = document.getElementById('moon-nerd');
  const litPath = document.getElementById('moon-svg-lit');

  let lastMinute = -1;
  on('tick', ({ now }) => {
    for (const c of cards) {
      setText(c.time, clockTime(c.place.tz, now));
    }
    const minute = Math.floor(now / 60000);
    if (minute === lastMinute) return;
    lastMinute = minute;

    for (const c of cards) {
      const day = sunAltitude(now, c.place.lat, c.place.lng) > -0.833;
      const h = localHour(c.place.tz, now);
      const awake = h >= 7 && h < 23;
      if (day !== c.isDay) {
        c.isDay = day;
        c.icon.innerHTML = day ? SUN : MOON_ICON;
      }
      setText(c.date, dayLabel(c.place.tz, now));
      setText(c.status, `${day ? MOON.sunUp : MOON.sunDown} · ${awake ? MOON.awake : MOON.asleep}`);
    }
    setText(diff, fmt(MOON.diff, globalVars(now)));

    const m = moonPhase(now);
    setText(phaseEl, fmt(MOON.caption, { phase: m.name, lit: Math.round(m.illumination * 100) }));
    setText(nerdEl, fmt(MOON.nerd, { age: m.age.toFixed(1) }));
    if (litPath) {
      const { d, mirror } = moonPath(m.fraction);
      litPath.setAttribute('d', d);
      litPath.setAttribute('transform', mirror ? 'scale(-1,1)' : '');
    }
  });
}
