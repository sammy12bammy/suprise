// Purple starfield: a far shell of twinkling stars that follows the camera
// (so stars behave as if infinitely far away), soft nebula sprites, and a near
// layer of dust in world space that gives parallax as the camera flies.

import * as THREE from 'three';
import { U, color, glowSprite, rng } from './shared.js';

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.62 + 0.38 * sin(uTime * aSpeed + aPhase);
    vAlpha = tw * uOpacity;
    vColor = aColor;
    gl_PointSize = aSize * uPixelRatio;
  }
`;

const STAR_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float core = smoothstep(0.5, 0.0, d);
    float halo = smoothstep(1.0, 0.0, d);
    float a = core + halo * halo * 0.35;
    gl_FragColor = vec4(vColor, a * vAlpha);
    #include <colorspace_fragment>
  }
`;

const DUST_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPointScale;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p += 0.12 * vec3(sin(uTime * 0.11 + aPhase), cos(uTime * 0.09 + aPhase * 1.7), sin(uTime * 0.07 + aPhase * 2.3));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float z = -mv.z;
    vAlpha = uOpacity * smoothstep(0.3, 1.6, z) * (0.55 + 0.45 * sin(uTime * 0.8 + aPhase * 5.0));
    gl_PointSize = min(14.0, aSize * uPointScale / max(z, 0.001));
  }
`;

const DUST_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float a = pow(1.0 - d, 2.0);
    gl_FragColor = vec4(uColor, a * vAlpha);
    #include <colorspace_fragment>
  }
`;

export function createStarfield({ mobile }) {
  const rand = rng(7);
  const root = new THREE.Group(); // follows the camera position
  root.name = 'starfield';
  const sky = new THREE.Group(); // rotates for drift + parallax
  root.add(sky);

  // ── Far stars ─────────────────────────────────────────────────────────────
  const N = mobile ? 2200 : 3600;
  const pos = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const phase = new Float32Array(N);
  const speed = new Float32Array(N);
  const col = new Float32Array(N * 3);
  const palette = [color('#ffffff'), color('#ece6ff'), color('#ddd6fe'), color('#c4b5fd'), color('#f5d0fe'), color('#a78bfa')];
  for (let i = 0; i < N; i++) {
    // uniform direction on a sphere
    const u = rand() * 2 - 1;
    const th = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    const R = 420 + rand() * 80;
    pos[i * 3] = r * Math.cos(th) * R;
    pos[i * 3 + 1] = u * R;
    pos[i * 3 + 2] = r * Math.sin(th) * R;
    const big = rand();
    size[i] = 1.1 + Math.pow(big, 7) * 4.2 + rand() * 0.6;
    phase[i] = rand() * Math.PI * 2;
    speed[i] = 0.4 + rand() * 1.8;
    const c = palette[Math.floor(Math.pow(rand(), 1.6) * palette.length)];
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  g.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  const starMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uPixelRatio: U.uPixelRatio, uOpacity: { value: 1 } },
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const stars = new THREE.Points(g, starMat);
  stars.frustumCulled = false;
  stars.renderOrder = -10;
  sky.add(stars);

  // ── Nebula: big, soft, additive sprites on the shell ──────────────────────
  const nebula = [];
  const blobs = [
    ['#7c3aed', [0.55, 0.35, -0.75], 520, 0.16],
    ['#4c1d95', [-0.6, 0.1, -0.8], 600, 0.22],
    ['#e879f9', [0.2, 0.6, -0.75], 360, 0.07],
    ['#6d28d9', [-0.2, -0.5, -0.85], 560, 0.15],
    ['#a78bfa', [0.85, -0.2, 0.4], 480, 0.08],
    ['#581c87', [-0.7, 0.4, 0.55], 620, 0.18],
    ['#c026d3', [0.1, -0.2, 0.95], 420, 0.06],
    ['#3b1d7a', [0.0, 0.95, 0.1], 700, 0.2],
  ];
  for (const [hex, dir, sz, op] of blobs) {
    const s = glowSprite(hex, sz, op);
    const v = new THREE.Vector3(...dir).normalize().multiplyScalar(380);
    s.position.copy(v);
    s.renderOrder = -11;
    s.userData.baseOpacity = op;
    sky.add(s);
    nebula.push(s);
  }

  // ── Near dust (space world only) ──────────────────────────────────────────
  const DN = mobile ? 260 : 480;
  const dpos = new Float32Array(DN * 3);
  const dsize = new Float32Array(DN);
  const dphase = new Float32Array(DN);
  for (let i = 0; i < DN; i++) {
    const u = rand() * 2 - 1;
    const th = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    const R = 1.6 + Math.pow(rand(), 0.7) * 16;
    dpos[i * 3] = r * Math.cos(th) * R;
    dpos[i * 3 + 1] = u * R;
    dpos[i * 3 + 2] = r * Math.sin(th) * R;
    dsize[i] = 0.012 + rand() * 0.03;
    dphase[i] = rand() * 100;
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  dg.setAttribute('aSize', new THREE.BufferAttribute(dsize, 1));
  dg.setAttribute('aPhase', new THREE.BufferAttribute(dphase, 1));
  const dustMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uPointScale: U.uPointScale, uOpacity: { value: 0.8 }, uColor: { value: color('#c4b5fd') } },
    vertexShader: DUST_VERT,
    fragmentShader: DUST_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const near = new THREE.Points(dg, dustMat);
  near.frustumCulled = false;

  let drift = 0;
  let px = 0;
  let py = 0;

  return {
    root,
    near,
    /** warmth: 0 (top of page, cool) → 1 (bottom, warm). */
    update({ dt, time, camera, pointer, motion, finePointer, warmth }) {
      root.position.copy(camera.position);
      if (motion) drift += dt * 0.006;
      // Pointer parallax on desktop; a slow automatic sway on touch devices.
      const tx = motion ? (finePointer ? pointer.x * 0.035 : Math.sin(time * 0.05) * 0.02) : 0;
      const ty = motion ? (finePointer ? pointer.y * 0.025 : Math.cos(time * 0.037) * 0.012) : 0;
      const k = 1 - Math.exp(-dt * 2.5);
      px += (tx - px) * k;
      py += (ty - py) * k;
      sky.rotation.set(py, drift + px, 0);
      for (const s of nebula) s.material.opacity = s.userData.baseOpacity * (0.85 + 0.5 * warmth);
    },
  };
}
