// Finale section: "not yet" before the target, the reveal after.
// Client-side time gating only: the message is readable in the source, by design.

import { FINALE } from '../content.js';
import { fmt, globalVars } from '../lib/format.js';
import { on, emit, state } from '../lib/events.js';

export function initFinale({ reduced, hasWebGL }) {
  const box = document.getElementById('finale-box');
  const before = box?.querySelector('.finale__before');
  const after = box?.querySelector('.finale__after');
  const message = document.getElementById('finale-message');
  const meta = document.getElementById('finale-meta');
  const title = document.getElementById('finale-title');
  if (!box) return;

  let revealed = false;
  let celebrated = false;

  // Keep the "unlocks in…" line fresh once a minute.
  let lastMin = -1;
  on('tick', ({ now }) => {
    const m = Math.floor(now / 60000);
    if (m === lastMin || revealed) return;
    lastMin = m;
    meta.textContent = fmt(FINALE.before.meta, globalVars(now));
  });

  function reveal() {
    if (revealed) return;
    revealed = true;
    const vars = globalVars();
    message.textContent = '';
    for (const para of FINALE.after.message) {
      const p = document.createElement('p');
      p.textContent = fmt(para, vars);
      message.appendChild(p);
    }
    before.hidden = true;
    after.hidden = false;
    // Move the section's accessible name to the new heading.
    title.removeAttribute('id');
    after.querySelector('h2').id = 'finale-title';
    box.dataset.state = 'after';
  }

  function celebrate() {
    if (celebrated) return;
    celebrated = true;
    state.celebrated = true;
    emit('celebrate', {});
    if (!hasWebGL() && !reduced()) confetti();
  }

  on('zero', ({ live }) => {
    reveal();
    if (live) celebrate();
  });

  // After the date, the fireworks go off the first time she reaches the finale.
  on('chapter', ({ id }) => {
    if (id === 'finale' && revealed) celebrate();
  });
}

/** CSS confetti, only used when WebGL is unavailable. */
function confetti() {
  const host = document.getElementById('confetti');
  if (!host) return;
  const colors = ['#a78bfa', '#e879f9', '#ddd6fe', '#7c3aed', '#f0abfc', '#fde68a'];
  for (let i = 0; i < 70; i++) {
    const c = document.createElement('i');
    c.style.left = `${Math.random() * 100}%`;
    c.style.background = colors[i % colors.length];
    c.style.setProperty('--x', `${(Math.random() - 0.5) * 30}vw`);
    c.style.setProperty('--r', `${(Math.random() - 0.5) * 1440}deg`);
    c.style.setProperty('--d', `${3 + Math.random() * 3}s`);
    c.style.animationDelay = `${Math.random() * 1.2}s`;
    c.style.transform = `rotate(${Math.random() * 360}deg)`;
    host.appendChild(c);
  }
  setTimeout(() => (host.textContent = ''), 8000);
}
