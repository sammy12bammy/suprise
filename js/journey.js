// The camera script: one list of keyframes for the whole scroll journey.
// Anchors are [chapterId, progress]. See CameraPath in scroll.js for fields.
//
// Adding a new stop later (e.g. a Boulder Flatirons world) = add a world in
// world.js and a few keyframes here.

const rotY = (v, yaw) => [v[0] * Math.cos(yaw) + v[2] * Math.sin(yaw), v[1], -v[0] * Math.sin(yaw) + v[2] * Math.cos(yaw)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * @param {object} o
 * @param {number} o.aspect      viewport width / height
 * @param {number} o.focusYaw    globe yaw that faces the arc toward the camera
 * @param {number[]} o.arcMid    arc midpoint (unit vector, globe-local)
 * @param {number[]} o.italy     the Italian end of the arc (unit vector, globe-local)
 * @param {number[]} o.tile      Italy tile focus point (world)
 * @param {number[]} o.moon      moon position (world)
 * @param {number[]} o.plane     the plane's current position (globe-local)
 */
export function buildKeyframes({ aspect, focusYaw, arcMid, italy, tile, moon, plane }) {
  const portrait = aspect < 1;
  const mid = rotY(arcMid, focusYaw);
  const ita = rotY(italy, focusYaw);
  const pln = rotY(plane, focusYaw);

  // Arc view: from above the arc's midpoint, a little lower so the arc reads as a bridge.
  const viewDir = norm(add(mid, [0, -0.5, 0.35]));
  const arcLook = [0, portrait ? 0.05 : 0.24, 0];
  const arcCam = add(arcLook, scale(viewDir, 3.25));

  const c = tile;
  // Moon framing: right of centre on wide screens, upper-middle on phones.
  const moonLook = portrait ? add(moon, [0, -4.5, 0]) : add(moon, [-7.5, -2.2, 0]);
  const moonCam = add(c, [-0.6, 2.6, 8.4]);

  const k = [
    // ── Space ───────────────────────────────────────────────────────────
    // Intro: looking straight up into the night sky. Nothing but stars.
    { at: ['intro', 0], world: 'space', pos: [0, -1.4, 10.5], look: [-3, 17, -4], fov: 55, focus: 0, fit: 0, rest: true },
    { at: ['hero', 0], world: 'space', pos: [0, -1.4, 10.5], look: [0, 10.2, -2], fov: 55, focus: 0, fit: 0, rest: true },
    { at: ['hero', 1], world: 'space', pos: [0, 0.2, 8.2], look: [0, 2.2, 0], fov: 52, focus: 0.15, fit: 0.3 },
    { at: ['flight', 0.16], world: 'space', pos: add(arcLook, scale(viewDir, 4.6)), look: arcLook, fov: 50, focus: 1, fit: 1 },
    { at: ['flight', 0.36], world: 'space', pos: arcCam, look: arcLook, fov: 48, focus: 1, fit: 1, rest: true },
    // Close-up on the little plane (a dolly along the same view direction).
    { at: ['flight', 0.6], world: 'space', pos: add(pln, scale(viewDir, 0.95)), look: add(pln, [0, portrait ? -0.06 : 0, 0]), fov: 46, focus: 1, fit: 0.35 },
    { at: ['flight', 0.78], world: 'space', pos: add(pln, scale(viewDir, 1.05)), look: pln, fov: 46, focus: 1, fit: 0.35 },
    { at: ['flight', 0.96], world: 'space', pos: add(arcCam, scale(viewDir, -0.25)), look: lerp3(arcLook, [0, 0.4, 0], 0.5), fov: 48, focus: 1, fit: 1 },
    { at: ['italy', 0.06], world: 'space', pos: scale(norm(add(ita, [0, 0.12, 0.1])), 2.0), look: [0, 0, 0], fov: 46, focus: 1, fit: 0.9 },
    { at: ['italy', 0.13], world: 'space', pos: scale(ita, 1.14), look: scale(ita, 0.2), fov: 44, focus: 1, fit: 0 },
    // ── Italy (the cut happens under the veil) ─────────────────────────
    {
      at: ['italy', 0.17],
      world: 'italy',
      pos: add(c, [0.6, 17, 3.0]),
      look: c,
      fov: 46,
      fit: 0.3,
      veil: [
        ['italy', 0.07],
        ['italy', 0.3],
      ],
    },
    { at: ['italy', 0.36], world: 'italy', pos: add(c, [1.9, 5.3, 5.7]), look: add(c, [0, 0, -0.1]), fov: 46, fit: 0.5, rest: true },
    { at: ['italy', 0.7], world: 'italy', pos: add(c, [-1.4, 4.9, 6.0]), look: add(c, [0, 0, -0.2]), fov: 46, fit: 0.5 },
    { at: ['italy', 1], world: 'italy', pos: add(c, [-1.1, 4.0, 7.8]), look: add(c, [-0.4, 1.4, -2.5]), fov: 48, fit: 0.4 },
    // ── Moon ─────────────────────────────────────────────────────────────
    { at: ['moon', 0.3], world: 'italy', pos: moonCam, look: moonLook, fov: 50, fit: 0, rest: true },
    { at: ['moon', 0.85], world: 'italy', pos: add(moonCam, [0.3, 0.4, 0.3]), look: add(moonLook, [0.6, 0.3, 0]), fov: 50, fit: 0 },
    // ── Finale: back down over her cities, sky above for fireworks ─────
    { at: ['finale', 0.25], world: 'italy', pos: add(c, [0.4, 3.2, 10.8]), look: add(c, [0, portrait ? 7.2 : 4.6, -8]), fov: 52, fit: 0.25, rest: true },
    { at: ['finale', 1], world: 'italy', pos: add(c, [0.4, 3.2, 10.8]), look: add(c, [0, portrait ? 7.2 : 4.6, -8]), fov: 52, fit: 0.25 },
    // ── Homebound: zoom out of Italy, back to the planet, plane flying home ──
    { at: ['home', 0.02], world: 'italy', pos: add(c, [0.3, 15, 6]), look: c, fov: 50, fit: 0.3 },
    {
      at: ['home', 0.16],
      world: 'space',
      pos: scale(norm(add(ita, [0, 0.12, 0.1])), 1.3),
      look: scale(ita, 0.3),
      fov: 46,
      focus: 1,
      fit: 0,
      veil: [
        ['home', 0.04],
        ['home', 0.32],
      ],
    },
    { at: ['home', 0.48], world: 'space', pos: arcCam, look: arcLook, fov: 48, focus: 1, fit: 1, rest: true },
    // …then glide in close to the little plane and stay there to the end of the page.
    { at: ['home', 0.85], world: 'space', pos: add(pln, scale(viewDir, 1.1)), look: add(pln, [0, portrait ? -0.12 : -0.05, 0]), fov: 46, focus: 1, fit: 0.4 },
  ];

  return k.map((f) => adapt(f, aspect));
}

/** Phones: dolly back (by `fit`) and widen a touch so wide subjects still fit. */
function adapt(f, aspect) {
  if (aspect >= 1) return f;
  const fit = f.fit ?? 0.5;
  const s = 1 + (Math.pow(1 / aspect, 0.8) - 1) * fit;
  const pos = add(f.look, scale([f.pos[0] - f.look[0], f.pos[1] - f.look[1], f.pos[2] - f.look[2]], s));
  return { ...f, pos, fov: (f.fov ?? 50) + 8 * (1 - aspect) };
}
