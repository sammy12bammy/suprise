// Bootstrap. Everything text-based (countdown, clocks, notes, finale)
// starts first and works on its own. The 3D world is loaded afterwards with a
// dynamic import; if WebGL is missing or anything fails, the page stays a
// styled text page (html.no-webgl).
//
// The render loop, resize and visibility pause live in world.js.

import * as CONTENT from './content.js';
import { fmt, globalVars } from './lib/format.js';
import { now, remainingMs, planeProgress } from './lib/time.js';
import { emit } from './lib/events.js';
import { shouldReturnToFinale, rememberFinaleSeen } from './lib/visits.js';
import { Chapters } from './scroll.js';
import { initCountdown } from './ui/countdown.js';
import { initFlight } from './ui/flight.js';
import { initClocks } from './ui/clocks.js';
import { initLandmarks } from './ui/landmarks.js';
import { initFinale } from './ui/finale.js';

const root = document.documentElement;
root.classList.add('booted'); // tells index.html the modules loaded (see the file:// notice)
const reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
const isReduced = () => reducedMQ.matches;
const coarse = window.matchMedia('(pointer: coarse)').matches;
const finePointer = window.matchMedia('(pointer: fine)').matches;
const mobile = coarse || Math.min(window.screen.width, window.screen.height) < 600;
let hasGL = false;

// ── 1. Copy from content.js ────────────────────────────────────────────────
document.title = CONTENT.META.title;
const vars = globalVars();
for (const el of document.querySelectorAll('[data-copy]')) {
  const v = el.dataset.copy.split('.').reduce((o, k) => (o == null ? o : o[k]), CONTENT);
  if (typeof v === 'string') el.textContent = fmt(v, vars);
}

// ── 2. Text UI ─────────────────────────────────────────────────────────────
initCountdown();
initFlight();
initClocks();
initLandmarks();
initFinale({ reduced: isReduced, hasWebGL: () => hasGL });

// ── 3. Chapters / scroll (also drives reveals when there's no WebGL) ───────
const chapters = new Chapters(document.querySelectorAll('.chapter'));
chapters.onChange((id) => {
  if (id === 'finale' || id === 'home') rememberFinaleSeen();
  emit('chapter', { id });
});

// Coming back? Open straight on the finale (see RETURN_TO_FINALE in config.js).
if (shouldReturnToFinale({ done: remainingMs() <= 0 })) {
  root.classList.add('is-returning');
  window.scrollTo(0, chapters.px('finale', 0.25));
}
document.getElementById('replay')?.addEventListener('click', () => window.scrollTo(0, 0));
const hints = [...document.querySelectorAll('.scroll-hint[data-hint-for]')];
function onScrollFrame() {
  chapters.update(window.scrollY);
  // A hint fades once you start scrolling its section (unless it's the "unlocked" alert).
  for (const h of hints) h.classList.toggle('is-faded', chapters.raw(h.dataset.hintFor) > 0.12 && !h.classList.contains('is-alert'));
}
let scrollQueued = false;
window.addEventListener(
  'scroll',
  () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      scrollQueued = false;
      onScrollFrame();
    });
  },
  { passive: true },
);
window.addEventListener('resize', () => {
  if (hasGL) return; // world.js handles layout when 3D is running
  chapters.layout();
  onScrollFrame();
});
onScrollFrame();

// ── 4. The one-second ticker (aligned to the clock, never accumulating) ───
let zeroFired = false;
let firstTick = true;
let tickTimer = 0;
function tick() {
  clearTimeout(tickTimer);
  const t = now();
  const remaining = remainingMs(t);
  emit('tick', { now: t, remaining, progress: planeProgress(t) });
  if (remaining <= 0 && !zeroFired) {
    zeroFired = true;
    emit('zero', { live: !firstTick });
  }
  firstTick = false;
  tickTimer = setTimeout(tick, 1000 - (now() % 1000) + 15);
}
tick();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) tick(); // recompute from the clock on return
});

// ── 5. 3D ──────────────────────────────────────────────────────────────────
function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function fallback() {
  hasGL = false;
  root.classList.add('no-webgl');
  root.classList.remove('gl-ready');
  chapters.layout();
  onScrollFrame();
}

if (webglAvailable()) {
  hasGL = true;
  import('./world.js')
    .then((m) =>
      m.startWorld({
        canvas: document.getElementById('scene'),
        chapters,
        isReduced,
        mobile,
        finePointer,
      }),
    )
    .catch((err) => {
      console.info('3D unavailable, showing the text version:', String(err?.stack || err));
      fallback();
    });
} else {
  fallback();
}
