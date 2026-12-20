// Purple fireworks. One Points object, a ring buffer of particles, physics in
// the vertex shader (drag + gravity), so launching a burst is just writing
// a few attributes. Bursts spawn in front of whatever the camera is looking at.

import * as THREE from 'three';
import { U, color, glowSprite, rng } from './shared.js';

const VERT = /* glsl */ `
  attribute vec3 aOrigin;
  attribute vec3 aVel;
  attribute vec3 aColor;
  attribute float aStart;
  attribute float aLife;
  attribute float aSize;
  uniform float uNow;
  uniform float uPointScale;
  varying vec3 vColor;
  varying float vA;
  void main() {
    float age = uNow - aStart;
    float alive = step(0.0, age) * step(age, aLife);
    float k = 1.7;
    vec3 p = aOrigin + aVel * (1.0 - exp(-k * age)) / k;
    p.y -= 1.4 * age * age;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float life = clamp(age / aLife, 0.0, 1.0);
    float flicker = 0.75 + 0.25 * sin(age * 38.0 + aSize * 50.0);
    vA = alive * pow(1.0 - life, 1.4) * flicker;
    vColor = mix(aColor, vec3(1.0), smoothstep(0.12, 0.0, age) * 0.8);
    gl_PointSize = alive * min(40.0, aSize * (1.0 - 0.5 * life) * uPointScale / max(-mv.z, 0.001));
  }
`;
const FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0 || vA < 0.005) discard;
    float a = (smoothstep(1.0, 0.0, d) * 0.7 + smoothstep(0.4, 0.0, d) * 1.4) * vA;
    gl_FragColor = vec4(vColor, a);
    #include <colorspace_fragment>
  }
`;

const PALETTES = [
  ['#e879f9', '#f0abfc'],
  ['#a78bfa', '#ddd6fe'],
  ['#ffffff', '#c4b5fd'],
  ['#fde68a', '#f5d0fe'],
  ['#7c3aed', '#e879f9'],
];

export function createFireworks({ mobile }) {
  const P = mobile ? 900 : 1600;
  const K = mobile ? 90 : 140; // particles per burst
  const geo = new THREE.BufferGeometry();
  const attrs = {
    aOrigin: new Float32Array(P * 3),
    aVel: new Float32Array(P * 3),
    aColor: new Float32Array(P * 3),
    aStart: new Float32Array(P).fill(-1e6),
    aLife: new Float32Array(P).fill(1),
    aSize: new Float32Array(P),
  };
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P * 3), 3));
  const ba = {};
  for (const [k, arr] of Object.entries(attrs)) {
    ba[k] = new THREE.BufferAttribute(arr, arr.length === P ? 1 : 3);
    ba[k].setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(k, ba[k]);
  }
  const uNow = { value: 0 };
  const points = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { uNow, uPointScale: U.uPointScale },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 50;

  const group = new THREE.Group();
  group.name = 'fireworks';
  group.add(points);
  const flashes = Array.from({ length: 6 }, () => {
    const s = glowSprite('#f5d0fe', 1, 0);
    s.material.depthTest = false;
    s.renderOrder = 49;
    group.add(s);
    return { s, start: -1e6 };
  });

  const rand = rng(2027);
  let cursor = 0;
  let flashCursor = 0;
  let now = 0;
  const schedule = [];
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const center = new THREE.Vector3();

  function burst(camera, { heart = false } = {}) {
    camera.getWorldDirection(fwd);
    right.crossVectors(fwd, camera.up).normalize();
    up.crossVectors(right, fwd).normalize();
    const D = 26 + rand() * 10;
    const halfH = Math.tan(((camera.fov / 2) * Math.PI) / 180) * D;
    const halfW = halfH * camera.aspect;
    center
      .copy(camera.position)
      .addScaledVector(fwd, D)
      .addScaledVector(right, (rand() - 0.5) * 1.3 * halfW)
      .addScaledVector(up, (0.05 + rand() * 0.55) * halfH);
    const speed = (heart ? 0.32 : 0.36 + rand() * 0.18) * halfH;
    const [c1, c2] = PALETTES[Math.floor(rand() * PALETTES.length)].map(color);
    const n = heart ? Math.round(K * 1.2) : K;
    for (let i = 0; i < n; i++) {
      const j = cursor;
      cursor = (cursor + 1) % P;
      let vx;
      let vy;
      let vz;
      if (heart) {
        const t = (i / n) * Math.PI * 2;
        const hx = 16 * Math.sin(t) ** 3;
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        const jitter = 0.94 + rand() * 0.08;
        vx = (hx / 16) * jitter;
        vy = (hy / 16) * jitter + 0.15;
        vz = (rand() - 0.5) * 0.1;
      } else {
        const u = rand() * 2 - 1;
        const th = rand() * Math.PI * 2;
        const r = Math.sqrt(1 - u * u);
        const s = 0.82 + rand() * 0.18;
        vx = r * Math.cos(th) * s;
        vy = u * s;
        vz = r * Math.sin(th) * s;
      }
      const v = new THREE.Vector3()
        .addScaledVector(right, vx * speed * 1.7)
        .addScaledVector(up, vy * speed * 1.7)
        .addScaledVector(fwd, vz * speed * 1.7);
      attrs.aOrigin.set([center.x, center.y, center.z], j * 3);
      attrs.aVel.set([v.x, v.y, v.z], j * 3);
      const c = rand() < 0.5 ? c1 : c2;
      attrs.aColor.set([c.r, c.g, c.b], j * 3);
      attrs.aStart[j] = now + rand() * 0.05;
      attrs.aLife[j] = (heart ? 2.4 : 1.6) + rand() * 0.9;
      attrs.aSize[j] = 0.32 + rand() * 0.34;
    }
    for (const b of Object.values(ba)) b.needsUpdate = true;
    const f = flashes[flashCursor];
    flashCursor = (flashCursor + 1) % flashes.length;
    f.s.position.copy(center);
    f.s.material.color.copy(c1);
    f.s.scale.setScalar(speed * 2.2);
    f.start = now;
  }

  return {
    group,
    get busy() {
      return schedule.length > 0;
    },
    /** A short show: a volley of bursts with a heart in the middle. */
    show() {
      const times = [0, 0.35, 0.9, 1.5, 1.9, 2.6, 3.2, 3.9, 4.6, 5.4];
      times.forEach((t, i) => schedule.push({ at: now + t, heart: i === 4 }));
    },
    /** Occasional single burst while the finale is on screen. */
    ambient() {
      if (schedule.length === 0) schedule.push({ at: now + 1.4 + rand() * 1.8, heart: rand() < 0.15 });
    },
    update({ dt, camera }) {
      now += dt;
      uNow.value = now;
      for (let i = schedule.length - 1; i >= 0; i--) {
        if (schedule[i].at <= now) {
          burst(camera, schedule[i]);
          schedule.splice(i, 1);
        }
      }
      for (const f of flashes) {
        const age = now - f.start;
        f.s.material.opacity = age < 0.5 ? (1 - age / 0.5) * 0.85 : 0;
      }
    },
  };
}
