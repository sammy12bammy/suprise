// The big DD : HH : MM : SS countdown. Real DOM text; recomputed from the clock
// on every tick (never decremented), so it can't drift or fall behind.

import { HERO } from '../content.js';
import { breakdown, TARGET_MS } from '../lib/time.js';
import { fmt, globalVars, prettyTargetDate } from '../lib/format.js';
import { on } from '../lib/events.js';

const pad = (n) => String(n).padStart(2, '0');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function initCountdown() {
  const root = document.getElementById('countdown');
  if (!root) return;
  const nums = Object.fromEntries([...root.querySelectorAll('[data-unit]')].map((el) => [el.dataset.unit, el]));
  const under = document.getElementById('hero-under');
  let stage = '';
  let lastLabel = '';

  on('tick', ({ remaining }) => {
    const b = breakdown(remaining);
    for (const k of ['days', 'hours', 'minutes', 'seconds']) {
      const v = pad(b[k]);
      if (nums[k] && nums[k].textContent !== v) nums[k].textContent = v;
    }

    const next = remaining <= 0 ? 'done' : remaining <= 3600e3 ? 'hour' : remaining <= 86400e3 ? 'day' : 'normal';
    if (next !== stage) {
      stage = next;
      root.classList.toggle('is-final-day', stage === 'day');
      root.classList.toggle('is-final-hour', stage === 'hour');
      root.classList.toggle('is-done', stage === 'done');
      const vars = globalVars();
      under.textContent = fmt(
        stage === 'done' ? HERO.arrived : stage === 'hour' ? HERO.finalHour : stage === 'day' ? HERO.finalDay : HERO.under,
        vars,
      );
    }

    // Screen readers: a calm label that changes once a minute, not a per-second live region.
    const label =
      remaining <= 0
        ? `Countdown complete. ${HERO.arrived}`
        : remaining < 60000
          ? `Less than a minute until ${prettyTargetDate()}`
          : `${plural(b.days, 'day')}, ${plural(b.hours, 'hour')} and ${plural(b.minutes, 'minute')} until ${prettyTargetDate()}`;
    if (label !== lastLabel) {
      lastLabel = label;
      root.setAttribute('aria-label', label);
    }
  });

  // Every scroll hint (intro + hero) turns into "something unlocked" at zero.
  on('zero', () => {
    for (const h of document.querySelectorAll('.scroll-hint')) {
      const text = h.querySelector('[data-copy]');
      if (text) text.textContent = HERO.scrollHintArrived;
      h.classList.add('is-alert');
    }
  });

  return { targetMs: TARGET_MS };
}
