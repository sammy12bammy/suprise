// Landmark note cards. The HTML chips are the accessible way in; the 3D models
// emit the same 'landmark' event when tapped.

import { LANDMARKS } from '../content.js';
import { fmt, globalVars } from '../lib/format.js';
import { emit, on } from '../lib/events.js';

export function initLandmarks() {
  const chips = document.getElementById('landmark-chips');
  const dialog = document.getElementById('note');
  const title = document.getElementById('note-title');
  const place = document.getElementById('note-place');
  const text = document.getElementById('note-text');
  const byId = Object.fromEntries(LANDMARKS.map((l) => [l.id, l]));
  const chipEls = {};

  for (const l of LANDMARKS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dataset.landmark = l.id;
    b.innerHTML = '<span></span><small></small>';
    b.firstChild.textContent = l.name;
    b.lastChild.textContent = l.place;
    b.setAttribute('aria-haspopup', 'dialog');
    b.addEventListener('click', () => emit('landmark', { id: l.id }));
    b.addEventListener('pointerenter', () => emit('landmark-hover', { id: l.id, from: 'chip' }));
    b.addEventListener('pointerleave', () => emit('landmark-hover', { id: null, from: 'chip' }));
    b.addEventListener('focus', () => emit('landmark-hover', { id: l.id, from: 'chip' }));
    b.addEventListener('blur', () => emit('landmark-hover', { id: null, from: 'chip' }));
    chips.appendChild(b);
    chipEls[l.id] = b;
  }

  let opener = null;
  on('landmark', ({ id }) => {
    const l = byId[id];
    if (!l || !dialog) return;
    opener = document.activeElement;
    place.textContent = l.place;
    title.textContent = l.name;
    text.textContent = fmt(l.note, globalVars());
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  });

  // 3D hover highlights the matching chip.
  on('landmark-hover', ({ id, from }) => {
    if (from === 'chip') return;
    for (const [k, el] of Object.entries(chipEls)) el.classList.toggle('is-hot', k === id);
  });

  if (dialog) {
    // Click on the backdrop closes.
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (opener && typeof opener.focus === 'function') opener.focus({ preventScroll: true });
      opener = null;
    });
  }
}
