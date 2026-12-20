// Purple dotted globe: land dots sampled from a Natural Earth land mask,
// ocean with real day/night shading, a fresnel atmosphere, pulsing pins,
// and the great-circle arc that draws itself in.

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { latLngToVec3, centralAngle, arcHeightFor, arcPoint } from '../lib/geo.js';
import { sunPosition } from '../lib/astro.js';
import { U, color, glowSprite, rng, GLSL_ARC } from './shared.js';

// ── Shaders ────────────────────────────────────────────────────────────────
const OCEAN_VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vWN;
  varying vec3 vWP;
  void main() {
    vN = normal;
    vWN = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWP = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const OCEAN_FRAG = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uNight;
  uniform vec3 uDay;
  uniform vec3 uRim;
  uniform vec3 uTerm;
  varying vec3 vN;
  varying vec3 vWN;
  varying vec3 vWP;
  void main() {
    float s = dot(normalize(vN), uSun);
    float day = smoothstep(-0.18, 0.35, s);
    vec3 col = mix(uNight, uDay, day);
    vec3 V = normalize(cameraPosition - vWP);
    float fr = 1.0 - max(dot(normalize(vWN), V), 0.0);
    col += uRim * pow(fr, 2.6) * (0.35 + 0.65 * day);
    col += uTerm * exp(-s * s * 160.0) * 0.022; // a faint magenta terminator line
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const DOT_VERT = /* glsl */ `
  attribute vec3 aPos;
  attribute float aRand;
  uniform float uSize;
  uniform vec3 uSun;
  varying vec2 vUv;
  varying float vDay;
  varying float vRand;
  varying float vFacing;
  void main() {
    vec3 n = aPos;
    vec3 up = abs(n.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 t = normalize(cross(up, n));
    vec3 b = cross(n, t);
    vec3 p = n * 1.003 + (t * position.x + b * position.y) * uSize;
    vUv = position.xy;
    vRand = aRand;
    vDay = dot(n, uSun);
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vec3 wn = normalize(mat3(modelMatrix) * n);
    vFacing = dot(wn, normalize(cameraPosition - wp.xyz));
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const DOT_FRAG = /* glsl */ `
  uniform vec3 uDayCol;
  uniform vec3 uNightCol;
  uniform vec3 uCity;
  uniform float uTime;
  varying vec2 vUv;
  varying float vDay;
  varying float vRand;
  varying float vFacing;
  void main() {
    float d = length(vUv);
    if (d > 1.0) discard;
    float a = smoothstep(1.0, 0.55, d);
    float day = smoothstep(-0.12, 0.3, vDay);
    vec3 col = mix(uNightCol, uDayCol, day);
    float city = step(0.92, vRand) * (1.0 - smoothstep(-0.3, 0.02, vDay));
    col = mix(col, uCity * (0.85 + 0.3 * sin(uTime * 1.7 + vRand * 80.0)), city);
    float limb = smoothstep(-0.02, 0.3, vFacing);
    gl_FragColor = vec4(col, a * limb * mix(0.5, 1.0, max(day, city)));
    #include <colorspace_fragment>
  }
`;

const ATMO_VERT = /* glsl */ `
  varying vec3 vWN;
  varying vec3 vWP;
  void main() {
    vWN = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWP = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const ATMO_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uEdge;
  uniform float uIntensity;
  varying vec3 vWN;
  varying vec3 vWP;
  void main() {
    vec3 V = normalize(cameraPosition - vWP);
    float d = -dot(normalize(vWN), V);
    float g = pow(clamp(d / uEdge, 0.0, 1.0), 2.4);
    gl_FragColor = vec4(uColor, g * uIntensity);
    #include <colorspace_fragment>
  }
`;

const ARC_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWN;
  varying vec3 vWP;
  void main() {
    vUv = uv;
    vWN = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWP = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const ARC_FRAG = /* glsl */ `
  uniform float uDraw;
  uniform float uProgress;
  uniform float uTime;
  uniform float uGlow;
  uniform vec3 uColA;
  uniform vec3 uColB;
  varying vec2 vUv;
  varying vec3 vWN;
  varying vec3 vWP;
  void main() {
    float x = vUv.x;
    if (x > uDraw) discard;
    vec3 col = mix(uColA, uColB, smoothstep(0.0, 1.0, x));
    float flown = step(x, uProgress);
    float dash = step(0.5, fract(x * 70.0 - uTime * 0.5));
    float a = mix(0.28 + 0.5 * dash, 1.0, flown);
    float head = smoothstep(uDraw - 0.05, uDraw, x) * (1.0 - step(0.999, uDraw));
    col += vec3(head * 0.8);
    if (uGlow > 0.5) {
      vec3 V = normalize(cameraPosition - vWP);
      float f = abs(dot(normalize(vWN), V));
      a *= f * f * mix(0.22, 0.45, flown);
    }
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }
`;

const FLOW_VERT = /* glsl */ `
  ${GLSL_ARC}
  attribute float aOff;
  attribute float aSpeed;
  uniform float uTime;
  uniform float uDraw;
  uniform float uPointScale;
  varying float vA;
  void main() {
    float t = fract(aOff + uTime * 0.035 * aSpeed);
    vec3 p = arcPos(t);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vA = step(t, uDraw) * smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.92, t);
    gl_PointSize = min(18.0, 0.018 * uPointScale / max(-mv.z, 0.001));
  }
`;
const FLOW_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0 || vA < 0.01) discard;
    float a = pow(1.0 - d, 1.8) * vA;
    gl_FragColor = vec4(uColor, a);
    #include <colorspace_fragment>
  }
`;

const RING_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  varying float vA;
  varying vec2 vUv;
  void main() {
    float k = fract(uTime * 0.45 + uPhase);
    vA = 1.0 - k;
    vUv = uv;
    vec3 p = position * (0.35 + 1.4 * k);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const RING_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vA;
  void main() {
    gl_FragColor = vec4(uColor, vA * 0.85);
    #include <colorspace_fragment>
  }
`;

// ── Build ──────────────────────────────────────────────────────────────────
function sampleMask(mask, lat, lng) {
  const x = Math.min(mask.width - 1, Math.max(0, Math.floor(((lng + 180) / 360) * mask.width)));
  const y = Math.min(mask.height - 1, Math.max(0, Math.floor(((90 - lat) / 180) * mask.height)));
  return mask.data[(y * mask.width + x) * 4] / 255;
}

export function createGlobe({ landMask, mobile, route }) {
  const root = new THREE.Group();
  root.name = 'globe';
  const spin = new THREE.Group(); // yaw (idle spin / focus on the arc)
  root.add(spin);
  const sun = { value: new THREE.Vector3(1, 0, 0) };

  // Ocean
  const ocean = new THREE.Mesh(
    new THREE.SphereGeometry(1, mobile ? 56 : 72, mobile ? 40 : 52),
    new THREE.ShaderMaterial({
      uniforms: {
        uSun: sun,
        uNight: { value: color('#0b0520') },
        uDay: { value: color('#26105a') },
        uRim: { value: color('#a78bfa') },
        uTerm: { value: color('#e879f9') },
      },
      vertexShader: OCEAN_VERT,
      fragmentShader: OCEAN_FRAG,
    }),
  );
  spin.add(ocean);

  // Land dots on a Fibonacci sphere, kept where the mask says land.
  let dots = null;
  if (landMask) {
    const N = mobile ? 30000 : 46000;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const centers = [];
    const rand = rng(42);
    for (let i = 0; i < N; i++) {
      const y = 1 - ((i + 0.5) / N) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = i * golden;
      const x = Math.cos(th) * r;
      const z = Math.sin(th) * r;
      const lat = (Math.asin(y) * 180) / Math.PI;
      const lng = (Math.atan2(x, z) * 180) / Math.PI;
      if (lat < -62) continue; // skip Antarctica's dense cap; it's just a white smear from most angles
      if (sampleMask(landMask, lat, lng) > 0.5) centers.push(x, y, z, rand());
    }
    const n = centers.length / 4;
    const aPos = new Float32Array(n * 3);
    const aRand = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      aPos[i * 3] = centers[i * 4];
      aPos[i * 3 + 1] = centers[i * 4 + 1];
      aPos[i * 3 + 2] = centers[i * 4 + 2];
      aRand[i] = centers[i * 4 + 3];
    }
    const base = new THREE.PlaneGeometry(2, 2);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.attributes.position);
    geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(aPos, 3));
    geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(aRand, 1));
    geo.instanceCount = n;
    dots = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: {
          uSize: { value: 0.4 * Math.sqrt((4 * Math.PI) / N) },
          uSun: sun,
          uTime: U.uTime,
          uDayCol: { value: color('#ddd6fe') },
          uNightCol: { value: color('#6d4fc4') },
          uCity: { value: color('#f9c6ff') },
        },
        vertexShader: DOT_VERT,
        fragmentShader: DOT_FRAG,
        transparent: true,
        depthWrite: false,
      }),
    );
    dots.frustumCulled = false;
    dots.renderOrder = 1;
    spin.add(dots);
  }

  // Atmosphere
  const atmoR = 1.17;
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(atmoR, 64, 40),
    new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: color('#9b6dff') },
        uEdge: { value: Math.sqrt(1 - 1 / (atmoR * atmoR)) },
        uIntensity: { value: 0.95 },
      },
      vertexShader: ATMO_VERT,
      fragmentShader: ATMO_FRAG,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  root.add(atmo);
  // A wide soft halo behind the planet.
  const halo = glowSprite('#7c3aed', 4.4, 0.35);
  halo.renderOrder = -5;
  root.add(halo);

  // ── Pins ─────────────────────────────────────────────────────────────────
  const pins = [];
  const ringGeo = new THREE.RingGeometry(0.75, 1, 40);
  const zAxis = new THREE.Vector3(0, 0, 1);
  const pinIds = Object.keys(CONFIG.PLACES);
  pinIds.forEach((id, i) => {
    const p = CONFIG.PLACES[id];
    const n = new THREE.Vector3(...latLngToVec3(p.lat, p.lng));
    const g = new THREE.Group();
    g.position.copy(n).multiplyScalar(1.004);
    g.quaternion.setFromUnitVectors(zAxis, n);
    const isEnd = id === route.from || id === route.to;
    const hex = id === 'boulder' ? '#e879f9' : '#f5d0fe';
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.ShaderMaterial({
        uniforms: { uTime: U.uTime, uPhase: { value: i * 0.33 }, uColor: { value: color(hex) } },
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    ring.scale.setScalar(isEnd ? 0.045 : 0.03);
    g.add(ring);
    const core = glowSprite(hex, isEnd ? 0.09 : 0.06, 1);
    g.add(core);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(isEnd ? 0.008 : 0.006, 16), new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }));
    g.add(dot);
    spin.add(g);
    pins.push({ id, label: p.label, local: n.clone().multiplyScalar(1.004), group: g });
  });

  // ── Arc ──────────────────────────────────────────────────────────────────
  const A = latLngToVec3(CONFIG.PLACES[route.from].lat, CONFIG.PLACES[route.from].lng);
  const B = latLngToVec3(CONFIG.PLACES[route.to].lat, CONFIG.PLACES[route.to].lng);
  const omega = centralAngle(A, B);
  const h = arcHeightFor(omega);
  const arc = { A, B, omega, h };

  class ArcCurve extends THREE.Curve {
    getPoint(t, target = new THREE.Vector3()) {
      const p = arcPoint(A, B, t, h, omega);
      return target.set(p[0], p[1], p[2]);
    }
  }
  const curve = new ArcCurve();
  const arcUniforms = {
    uDraw: { value: 0 },
    uProgress: { value: 0 },
    uTime: U.uTime,
    uColA: { value: color('#a78bfa') },
    uColB: { value: color('#f0abfc') },
  };
  const core = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 220, 0.0042, 6, false),
    new THREE.ShaderMaterial({
      uniforms: { ...arcUniforms, uGlow: { value: 0 } },
      vertexShader: ARC_VERT,
      fragmentShader: ARC_FRAG,
      transparent: true,
      depthWrite: false,
    }),
  );
  const glow = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 140, 0.016, 10, false),
    new THREE.ShaderMaterial({
      uniforms: { ...arcUniforms, uGlow: { value: 1 } },
      vertexShader: ARC_VERT,
      fragmentShader: ARC_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  core.renderOrder = 3;
  glow.renderOrder = 2;
  spin.add(glow, core);

  // Flowing particles along the arc (positions computed on the GPU).
  const FN = mobile ? 30 : 48;
  const off = new Float32Array(FN);
  const spd = new Float32Array(FN);
  const fr = rng(3);
  for (let i = 0; i < FN; i++) {
    off[i] = i / FN + fr() * 0.01;
    spd[i] = 0.8 + fr() * 0.5;
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FN * 3), 3));
  fg.setAttribute('aOff', new THREE.BufferAttribute(off, 1));
  fg.setAttribute('aSpeed', new THREE.BufferAttribute(spd, 1));
  const flow = new THREE.Points(
    fg,
    new THREE.ShaderMaterial({
      uniforms: {
        uA: { value: new THREE.Vector3(...A) },
        uB: { value: new THREE.Vector3(...B) },
        uOmega: { value: omega },
        uH: { value: h },
        uTime: U.uTime,
        uDraw: arcUniforms.uDraw,
        uPointScale: U.uPointScale,
        uColor: { value: color('#f5d0fe') },
      },
      vertexShader: FLOW_VERT,
      fragmentShader: FLOW_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  flow.frustumCulled = false;
  flow.renderOrder = 4;
  spin.add(flow);

  // ── Spin / focus ────────────────────────────────────────────────────────
  let spinAngle = 0.6;
  const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  return {
    root,
    spin,
    pins,
    arc,
    /** Yaw that puts a longitude facing +z (the camera side). */
    yawFor: (lng) => (-lng * Math.PI) / 180,
    setSun(ms) {
      const s = sunPosition(ms);
      sun.value.set(...latLngToVec3(s.lat, s.lng));
    },
    update({ dt, motion, focus, focusYaw, draw, progress }) {
      // Idle spin only while nobody's looking at the arc.
      if (motion && focus < 0.001) spinAngle = wrapPi(spinAngle + dt * 0.05);
      spin.rotation.y = spinAngle + focus * wrapPi(focusYaw - spinAngle);
      arcUniforms.uDraw.value = draw;
      arcUniforms.uProgress.value = progress;
    },
  };
}
