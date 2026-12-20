// Shared bits for all scenes: global uniforms, geometry merging, glow texture.

import * as THREE from 'three';

/** Uniform objects shared by reference across materials; world.js updates them. */
export const U = {
  uTime: { value: 0 },
  uPixelRatio: { value: 1 },
  // Pixels per world unit at distance 1 (viewport height / (2·tan(fov/2))). For size-attenuated points.
  uPointScale: { value: 600 },
};

export const color = (hex) => new THREE.Color(hex);

/**
 * Merge simple geometries into one non-indexed BufferGeometry with per-part vertex colors.
 * parts: [{ geometry, color: hex|THREE.Color, matrix?: THREE.Matrix4 }]
 * (A tiny stand-in for BufferGeometryUtils so we don't vendor addons.)
 */
export function mergeParts(parts) {
  let count = 0;
  const prepared = parts.map((p) => {
    let g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
    if (p.matrix) g.applyMatrix4(p.matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    count += g.attributes.position.count;
    return { g, c: p.color instanceof THREE.Color ? p.color : new THREE.Color(p.color) };
  });
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  let o = 0;
  for (const { g, c } of prepared) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array.subarray(0, n * 3), o * 3);
    nor.set(g.attributes.normal.array.subarray(0, n * 3), o * 3);
    for (let i = 0; i < n; i++) {
      col[(o + i) * 3] = c.r;
      col[(o + i) * 3 + 1] = c.g;
      col[(o + i) * 3 + 2] = c.b;
    }
    o += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

/** Matrix helper: translate / rotate (Euler xyz) / scale. */
export function mat({ p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) {
  const m = new THREE.Matrix4();
  m.compose(
    new THREE.Vector3(...p),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
    new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s)),
  );
  return m;
}

let glowTex = null;
/** A soft radial glow sprite texture, drawn once on a 2D canvas. */
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.14)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

export function glowSprite(hex, size, opacity = 1) {
  const m = new THREE.SpriteMaterial({
    map: glowTexture(),
    color: new THREE.Color(hex),
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  return s;
}

/** Pseudo-random with a seed, so procedural things are identical on every load. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** GLSL for a point on the flight arc; mirrors arcPoint() in lib/geo.js. */
export const GLSL_ARC = /* glsl */ `
  uniform vec3 uA;
  uniform vec3 uB;
  uniform float uOmega;
  uniform float uH;
  vec3 arcPos(float t) {
    float s = sin(uOmega);
    vec3 p = (sin((1.0 - t) * uOmega) * uA + sin(t * uOmega) * uB) / s;
    return p * (1.0 + uH * sin(3.14159265 * t));
  }
`;
