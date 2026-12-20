// Tiny event bus so features can listen without knowing about each other.
// Events used today:
//   'tick'       { now, remaining, progress }   once per second
//   'zero'       { live }                         once, when the countdown reaches 0
//   'landmark'   { id }                           a landmark was tapped (3D or button)
//   'chapter'    { id }                           the active section changed
//   'celebrate'  {}                               time for fireworks (finale)
//   'landmark-hover' { id, from }                 highlight sync between chips and 3D
// Future features (milestone orbs, gelato counter…) can subscribe here.

const bus = new EventTarget();

/** Tiny shared flags for late subscribers (e.g. the 3D world loads after the first tick). */
export const state = { celebrated: false };

export function emit(type, detail) {
  bus.dispatchEvent(new CustomEvent(type, { detail }));
}

export function on(type, fn) {
  const h = (e) => fn(e.detail);
  bus.addEventListener(type, h);
  return () => bus.removeEventListener(type, h);
}
