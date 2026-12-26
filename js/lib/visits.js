// Remembers (in this browser only) that she has already seen the finale, so a
// later visit can open straight on it. Nothing leaves the device: it's one
// localStorage flag. Private windows or cleared site data simply start fresh.
//
// ?fresh in the URL forgets the flag (for testing).

import { CONFIG } from '../config.js';

const KEY = 'until-april:seen-finale';

function storage(fn) {
  try {
    return fn(window.localStorage);
  } catch {
    return null; // storage blocked (some private modes): behave like a first visit
  }
}

/** Should this page load open on the finale? `done` = the countdown has hit zero. */
export function shouldReturnToFinale({ done }) {
  const params = new URLSearchParams(location.search);
  if (params.has('fresh')) {
    storage((s) => s.removeItem(KEY));
    return false;
  }
  // A reload or Back/Forward keeps wherever she was; only a fresh open jumps.
  const nav = performance.getEntriesByType?.('navigation')?.[0]?.type;
  if (nav && nav !== 'navigate') return false;
  const mode = CONFIG.RETURN_TO_FINALE || 'always';
  if (mode === 'never' || (mode === 'after' && !done)) return false;
  return storage((s) => s.getItem(KEY) === '1') === true;
}

/** Called when she reaches the finale. */
export function rememberFinaleSeen() {
  storage((s) => s.setItem(KEY, '1'));
}
