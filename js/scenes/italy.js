// "Her Italy": a low-poly terrain tile generated from a Natural Earth mask of
// the region (R = land, G = Italy), plus three procedural landmarks built from
// primitives. No model files.

import * as THREE from 'three';
import { U, color, glowSprite, mergeParts, mat, rng } from './shared.js';

const D2R = Math.PI / 180;
// Must match tools/make_masks.py (assets/italy-mask.png bounds).
export const MASK_BOUNDS = { lng0: 6, lng1: 19, lat0: 36, lat1: 47.5 };
const CLAT = 41.75;
const CLNG = 12.5;
const S = 2; // world units per degree of latitude
const COS = Math.cos(CLAT * D2R);
export const ITALY_BG = '#0c0618';

export function toTile(lat, lng) {
  return [(lng - CLNG) * COS * S, -(lat - CLAT) * S];
}

// ── Noise ──────────────────────────────────────────────────────────────────
function hash2(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < 4; i++) {
    s += a * vnoise(x * f, y * f);
    f *= 2;
    a *= 0.5;
  }
  return s / 0.9375;
}
const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ── Mask sampling ──────────────────────────────────────────────────────────
function makeSampler(mask) {
  const { width: W, height: H, data } = mask;
  const R = new Float32Array(W * H);
  const G = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    R[i] = data[i * 4] / 255;
    G[i] = data[i * 4 + 1] / 255;
  }
  // Two box-blur passes of the land channel → "how far inland" (mountain spines).
  const blur = (src, r) => {
    const tmp = new Float32Array(W * H);
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let s = 0;
        let n = 0;
        for (let k = -r; k <= r; k++) {
          const xx = x + k;
          if (xx >= 0 && xx < W) {
            s += src[y * W + xx];
            n++;
          }
        }
        tmp[y * W + x] = s / n;
      }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let s = 0;
        let n = 0;
        for (let k = -r; k <= r; k++) {
          const yy = y + k;
          if (yy >= 0 && yy < H) {
            s += tmp[yy * W + x];
            n++;
          }
        }
        out[y * W + x] = s / n;
      }
    return out;
  };
  const inland = blur(blur(R, 5), 5);
  const bil = (arr, lat, lng) => {
    const fx = ((lng - MASK_BOUNDS.lng0) / (MASK_BOUNDS.lng1 - MASK_BOUNDS.lng0)) * W - 0.5;
    const fy = ((MASK_BOUNDS.lat1 - lat) / (MASK_BOUNDS.lat1 - MASK_BOUNDS.lat0)) * H - 0.5;
    const x0 = Math.max(0, Math.min(W - 1, Math.floor(fx)));
    const y0 = Math.max(0, Math.min(H - 1, Math.floor(fy)));
    const x1 = Math.min(W - 1, x0 + 1);
    const y1 = Math.min(H - 1, y0 + 1);
    const tx = Math.min(1, Math.max(0, fx - x0));
    const ty = Math.min(1, Math.max(0, fy - y0));
    const a = arr[y0 * W + x0] + (arr[y0 * W + x1] - arr[y0 * W + x0]) * tx;
    const b = arr[y1 * W + x0] + (arr[y1 * W + x1] - arr[y1 * W + x0]) * tx;
    return a + (b - a) * ty;
  };
  return {
    land: (lat, lng) => bil(R, lat, lng),
    italy: (lat, lng) => bil(G, lat, lng),
    inland: (lat, lng) => bil(inland, lat, lng),
  };
}

// ── Landmarks ──────────────────────────────────────────────────────────────
function landmarkMaterial(opts = {}) {
  return new THREE.MeshLambertMaterial({ flatShading: true, emissive: color('#7c3aed'), emissiveIntensity: 0.12, ...opts });
}

function buildColosseum() {
  const g = new THREE.Group();
  const a = 1.0;
  const b = 0.84;
  const N = 28;
  const tierH = 0.26;
  const band = 0.04;
  const stone = '#ece6ff';
  const stoneDark = '#b8a8ee';
  const mats = [];

  // Which bays have fallen: the outer ring is missing on the south side (+z), as in Rome.
  const fallen = (th, tier) => (tier === 2 ? Math.sin(th) > 0.25 : tier === 1 ? Math.sin(th) > 0.72 : false);
  const outward = (th) => Math.atan2(b * Math.cos(th), a * Math.sin(th));
  const pillarGeo = new THREE.BoxGeometry(0.075, tierH - band, 0.1);
  const archGeo = new THREE.TorusGeometry(0.064, 0.02, 3, 7, Math.PI);
  const pillars = [];
  const arches = [];
  for (let t = 0; t < 3; t++)
    for (let i = 0; i < N; i++) {
      const th0 = (i / N) * Math.PI * 2;
      const thc = ((i + 0.5) / N) * Math.PI * 2;
      // A pillar stands if either neighbouring bay still stands.
      if (!fallen(((i - 0.5) / N) * Math.PI * 2, t) || !fallen(thc, t)) pillars.push([th0, t]);
      if (!fallen(thc, t)) arches.push([thc, t]);
    }
  const instMat = landmarkMaterial({ color: stone });
  mats.push(instMat);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  const P = new THREE.InstancedMesh(pillarGeo, instMat, pillars.length);
  pillars.forEach(([th, t], k) => {
    q.setFromAxisAngle(up, outward(th));
    m.compose(new THREE.Vector3(a * Math.cos(th), t * tierH + band + (tierH - band) / 2, b * Math.sin(th)), q, one);
    P.setMatrixAt(k, m);
  });
  const Ar = new THREE.InstancedMesh(archGeo, instMat, arches.length);
  arches.forEach(([th, t], k) => {
    q.setFromAxisAngle(up, outward(th));
    m.compose(new THREE.Vector3(a * Math.cos(th), t * tierH + tierH - 0.09, b * Math.sin(th)), q, one);
    Ar.setMatrixAt(k, m);
  });
  g.add(P, Ar);

  // Bands, attic, inner bowl, arena: one merged mesh.
  const parts = [];
  const ell = (geo, y, hex, sx = 1, sz = b / a) => parts.push({ geometry: geo, color: hex, matrix: mat({ p: [0, y, 0], s: [sx, 1, sz] }) });
  // Gap helpers: cylinder angle ψ relates to ellipse θ by ψ = π/2 − θ.
  const gapFor = (sinLimit) => {
    const th = Math.asin(sinLimit);
    return { start: Math.PI / 2 - th, len: Math.PI + 2 * th };
  };
  const g2 = gapFor(0.25);
  const g1 = gapFor(0.72);
  ell(new THREE.CylinderGeometry(1.07, 1.09, 0.05, 56), 0.025, stoneDark, 1, 0.86);
  ell(new THREE.CylinderGeometry(1.03, 1.03, band, 56, 1, true), tierH, stone, 1, 0.845);
  ell(new THREE.CylinderGeometry(1.03, 1.03, band, 56, 1, true, g1.start, g1.len), 2 * tierH, stone, 1, 0.845);
  ell(new THREE.CylinderGeometry(1.03, 1.03, band, 56, 1, true, g2.start, g2.len), 3 * tierH, stone, 1, 0.845);
  ell(new THREE.CylinderGeometry(1.03, 1.03, 0.2, 56, 1, true, g2.start, g2.len), 3 * tierH + 0.1, '#e2daff', 1, 0.845);
  // Inner ring wall (visible where the outer ring fell)
  ell(new THREE.CylinderGeometry(0.93, 0.93, 0.6, 48, 1, true), 0.3, stoneDark, 1, 0.84);
  // Tiered seating
  ell(new THREE.CylinderGeometry(0.68, 0.55, 0.2, 40, 1, true), 0.14, '#9d88dc', 1, 0.82);
  ell(new THREE.CylinderGeometry(0.8, 0.68, 0.2, 40, 1, true), 0.34, '#b4a2ea', 1, 0.83);
  ell(new THREE.CylinderGeometry(0.92, 0.8, 0.2, 40, 1, true), 0.54, '#9d88dc', 1, 0.84);
  // Arena floor
  parts.push({ geometry: new THREE.CircleGeometry(0.56, 32).rotateX(-Math.PI / 2), color: '#c9b8f5', matrix: mat({ p: [0, 0.05, 0], s: [1, 1, 0.82] }) });
  const mergedMat = landmarkMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mats.push(mergedMat);
  g.add(new THREE.Mesh(mergeParts(parts), mergedMat));
  return { group: g, mats, radius: 1.1, height: 1.0 };
}

function buildDuomo() {
  const parts = [];
  const add = (geometry, hex, m) => parts.push({ geometry, color: hex, matrix: m });
  const wall = '#f3eeff';
  const marble = '#b9a6ff';
  const dome = '#e27fcf';
  const roof = '#c46ab3';
  const oct = Math.PI / 8;

  // Nave (west, −x) with a pitched roof
  add(new THREE.BoxGeometry(1.1, 0.42, 0.46), wall, mat({ p: [-0.87, 0.21, 0] }));
  add(new THREE.BoxGeometry(1.1, 0.03, 0.48), marble, mat({ p: [-0.87, 0.2, 0] }));
  const tri = new THREE.Shape([new THREE.Vector2(-0.25, 0), new THREE.Vector2(0.25, 0), new THREE.Vector2(0, 0.17)]);
  add(new THREE.ExtrudeGeometry(tri, { depth: 1.1, bevelEnabled: false }).translate(0, 0, -0.55).rotateY(Math.PI / 2), roof, mat({ p: [-0.87, 0.42, 0] }));
  // Facade
  add(new THREE.BoxGeometry(0.05, 0.6, 0.52), wall, mat({ p: [-1.44, 0.3, 0] }));
  add(new THREE.BoxGeometry(0.06, 0.05, 0.53), marble, mat({ p: [-1.44, 0.45, 0] }));
  // Octagonal crossing + three apses (north, east, south)
  add(new THREE.CylinderGeometry(0.42, 0.42, 0.44, 8).rotateY(oct), wall, mat({ p: [0, 0.22, 0] }));
  for (const [dx, dz, rot] of [
    [0.42, 0, Math.PI / 2],
    [0, -0.42, Math.PI],
    [0, 0.42, 0],
  ]) {
    add(new THREE.CylinderGeometry(0.24, 0.24, 0.34, 8, 1, false, -Math.PI / 2, Math.PI), wall, mat({ p: [dx, 0.17, dz], r: [0, rot, 0] }));
    add(new THREE.ConeGeometry(0.26, 0.12, 8, 1, false, -Math.PI / 2, Math.PI), roof, mat({ p: [dx, 0.4, dz], r: [0, rot, 0] }));
  }
  // Drum
  add(new THREE.CylinderGeometry(0.36, 0.38, 0.3, 8).rotateY(oct), wall, mat({ p: [0, 0.59, 0] }));
  add(new THREE.CylinderGeometry(0.385, 0.385, 0.03, 8).rotateY(oct), marble, mat({ p: [0, 0.6, 0] }));
  // Brunelleschi's octagonal dome (a pointed lathe profile)
  const prof = [
    [0.36, 0],
    [0.355, 0.1],
    [0.335, 0.2],
    [0.295, 0.3],
    [0.235, 0.39],
    [0.16, 0.46],
    [0.08, 0.51],
    [0.045, 0.53],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(prof, 8, oct), dome, mat({ p: [0, 0.74, 0] }));
  // White ribs on the dome's corners
  for (let k = 0; k < 8; k++) {
    const phi = oct + (k / 8) * Math.PI * 2;
    const pts = prof.map((v) => new THREE.Vector3(v.x * Math.sin(phi) * 1.012, v.y + 0.74, v.x * Math.cos(phi) * 1.012));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.013, 3, false), '#ffffff');
  }
  // Lantern
  add(new THREE.CylinderGeometry(0.05, 0.06, 0.14, 8), wall, mat({ p: [0, 1.34, 0] }));
  add(new THREE.ConeGeometry(0.055, 0.13, 8), wall, mat({ p: [0, 1.47, 0] }));
  add(new THREE.SphereGeometry(0.026, 8, 6), '#fde68a', mat({ p: [0, 1.55, 0] }));
  // Giotto's campanile
  add(new THREE.BoxGeometry(0.17, 1.2, 0.17), wall, mat({ p: [-1.28, 0.6, 0.4] }));
  for (const y of [0.32, 0.62, 0.92]) add(new THREE.BoxGeometry(0.18, 0.03, 0.18), marble, mat({ p: [-1.28, y, 0.4] }));
  add(new THREE.BoxGeometry(0.21, 0.05, 0.21), marble, mat({ p: [-1.28, 1.22, 0.4] }));
  // Baptistery
  add(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 8).rotateY(oct), wall, mat({ p: [-1.9, 0.15, 0] }));
  add(new THREE.ConeGeometry(0.27, 0.15, 8).rotateY(oct), '#e6defc', mat({ p: [-1.9, 0.375, 0] }));

  const m = landmarkMaterial({ vertexColors: true });
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(mergeParts(parts), m);
  mesh.position.x = 0.6; // centre the footprint on the site
  group.add(mesh);
  return { group, mats: [m], radius: 1.5, height: 1.5 };
}

function buildPonteVecchio() {
  const parts = [];
  const add = (geometry, hex, m) => parts.push({ geometry, color: hex, matrix: m });
  // Side profile with three segmental arches, extruded across the bridge's width.
  const L = 1.0;
  const shape = new THREE.Shape();
  shape.moveTo(-L, -0.14);
  shape.lineTo(L, -0.14);
  shape.lineTo(L, 0.3);
  shape.lineTo(-L, 0.3);
  shape.lineTo(-L, -0.14);
  const span = 0.46;
  const rise = 0.15;
  const spring = 0.02;
  for (const cx of [-0.62, 0, 0.62]) {
    const x0 = cx - span / 2;
    const x1 = cx + span / 2;
    const r = (span * span) / 4 / (2 * rise) + rise / 2;
    const cy = spring + rise - r;
    const beta = Math.atan2(spring - cy, span / 2);
    const hole = new THREE.Path();
    hole.moveTo(x0, -0.1);
    hole.lineTo(x0, spring);
    hole.absarc(cx, cy, r, Math.PI - beta, beta, true);
    hole.lineTo(x1, -0.1);
    hole.lineTo(x0, -0.1);
    shape.holes.push(hole);
  }
  const deck = new THREE.ExtrudeGeometry(shape, { depth: 0.34, bevelEnabled: false, curveSegments: 7 })
    .translate(0, 0, -0.17)
    .rotateY(Math.PI / 2);
  add(deck, '#ddd3fa');
  // Shops overhanging both sides, with an open terrace in the middle.
  const r = rng(5);
  const shopCols = ['#f5d0fe', '#f0abfc', '#ddd6fe', '#fbcfe8', '#c4b5fd', '#e9d5ff'];
  for (const side of [-1, 1]) {
    for (let z = -0.92; z <= 0.93; z += 0.155) {
      if (Math.abs(z) < 0.2) continue;
      const h = side > 0 ? 0.22 : 0.13 + r() * 0.12;
      const c = shopCols[Math.floor(r() * shopCols.length)];
      add(new THREE.BoxGeometry(0.17, h, 0.14), c, mat({ p: [side * 0.13, 0.3 + h / 2, z] }));
      add(new THREE.BoxGeometry(0.2, 0.025, 0.155), '#c46ab3', mat({ p: [side * 0.135, 0.3 + h + 0.012, z] }));
      // little brackets under the overhang
      add(new THREE.BoxGeometry(0.03, 0.08, 0.03), '#b8a8ee', mat({ p: [side * 0.2, 0.25, z] }));
    }
  }
  // Vasari Corridor along the east side, across the whole bridge.
  add(new THREE.BoxGeometry(0.15, 0.1, 2.0), '#f3eeff', mat({ p: [0.13, 0.59, 0] }));
  add(new THREE.BoxGeometry(0.17, 0.02, 2.0), '#c46ab3', mat({ p: [0.13, 0.65, 0] }));

  const m = landmarkMaterial({ vertexColors: true });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(mergeParts(parts), m));
  return { group, mats: [m], radius: 1.1, height: 0.8 };
}

// ── Dust motes ─────────────────────────────────────────────────────────────
const MOTE_VERT = /* glsl */ `
  attribute float aPhase;
  uniform float uTime;
  uniform float uPointScale;
  varying float vA;
  void main() {
    vec3 p = position;
    p.x += sin(uTime * 0.13 + aPhase) * 0.35;
    p.z += cos(uTime * 0.11 + aPhase * 1.3) * 0.35;
    p.y = 0.3 + mod(position.y + uTime * 0.05, 5.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vA = smoothstep(0.3, 1.0, p.y) * smoothstep(5.3, 4.0, p.y) * (0.5 + 0.5 * sin(uTime + aPhase * 7.0));
    gl_PointSize = min(10.0, 0.05 * uPointScale / max(-mv.z, 0.001));
  }
`;
const MOTE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    gl_FragColor = vec4(uColor, pow(1.0 - d, 2.0) * vA * 0.8);
    #include <colorspace_fragment>
  }
`;

const SEA_VERT = /* glsl */ `
  varying vec3 vWP;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWP = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const SEA_FRAG = /* glsl */ `
  uniform vec3 uDeep;
  uniform vec3 uSheen;
  uniform vec3 uFog;
  uniform vec2 uHalf;
  uniform float uTime;
  varying vec3 vWP;
  void main() {
    vec2 q = vWP.xz / uHalf;
    float r = length(q);
    float w = sin(vWP.x * 2.6 + uTime * 0.5) * sin(vWP.z * 2.1 - uTime * 0.35);
    vec3 col = uDeep * (1.0 + 0.08 * w);
    vec3 V = normalize(cameraPosition - vWP);
    col += uSheen * pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0) * 0.35;
    col = mix(col, uFog, smoothstep(0.55, 1.0, r));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

// ── Build the tile ─────────────────────────────────────────────────────────
export function createItaly({ mask, mobile }) {
  const group = new THREE.Group();
  group.name = 'italy';
  const bg = color(ITALY_BG);
  const sampler = mask ? makeSampler(mask) : null;

  const xmax = (MASK_BOUNDS.lng1 - CLNG) * COS * S;
  const zmax = ((MASK_BOUNDS.lat1 - MASK_BOUNDS.lat0) / 2) * S;
  const GX = mobile ? 84 : 120;
  const cell = (2 * xmax) / GX;
  const GZ = Math.round((2 * zmax) / cell);

  // Landmark sites (tile coords). Rome's Colosseum nudged inland so it doesn't hang over the sea.
  const [romeX, romeZ] = toTile(41.8902, 12.4922);
  const [floX, floZ] = toTile(43.7696, 11.2558);
  const sites = {
    colosseum: { x: romeX + 0.8, z: romeZ + 0.1, r0: 1.15, r1: 1.8, scale: 0.85 },
    duomo: { x: floX + 0.15, z: floZ - 0.62, r0: 1.25, r1: 1.9, scale: 0.68 },
    pontevecchio: { x: floX - 0.2, z: floZ + 0.95, r0: 0.95, r1: 1.5, scale: 0.7 },
  };
  const padH = 0.12;

  const heightAt = (x, z) => {
    const lng = x / (COS * S) + CLNG;
    const lat = -z / S + CLAT;
    let land = 1;
    let italy = 1;
    let h;
    if (sampler) {
      land = sampler.land(lat, lng);
      italy = sampler.italy(lat, lng);
      const inl = sampler.inland(lat, lng);
      const n = fbm(x * 0.55 + 3.1, z * 0.55 - 1.7);
      let hl = 0.04 + Math.pow(inl, 1.6) * (0.2 + 0.55 * n);
      hl += sstep(45.7, 46.6, lat) * 0.5 * n; // the Alps
      const po = sstep(44.4, 44.9, lat) * (1 - sstep(45.4, 45.9, lat)) * sstep(7.3, 8.2, lng) * (1 - sstep(12.0, 12.8, lng));
      hl *= 1 - 0.75 * po; // flatten the Po valley
      h = -0.12 + (hl + 0.12) * sstep(0.32, 0.68, land);
    } else {
      h = 0.06 + fbm(x * 0.5, z * 0.5) * 0.25;
    }
    for (const s of Object.values(sites)) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < s.r1) {
        const f = 1 - sstep(s.r0, s.r1, d);
        h += (padH - h) * f;
        land = Math.max(land, f);
      }
    }
    // The Arno, a flat strip through Florence under the bridge.
    const pv = sites.pontevecchio;
    const ad = Math.abs(z - pv.z);
    if (ad < 0.5 && Math.abs(x - pv.x) < 1.8) {
      const f = (1 - sstep(0.2, 0.45, ad)) * (1 - sstep(1.2, 1.8, Math.abs(x - pv.x)));
      h += (padH - h) * f;
    }
    return { h, land, italy };
  };

  // Grid samples
  const VW = GX + 1;
  const hs = new Float32Array(VW * (GZ + 1));
  const ls = new Float32Array(VW * (GZ + 1));
  const is = new Float32Array(VW * (GZ + 1));
  for (let j = 0; j <= GZ; j++)
    for (let i = 0; i <= GX; i++) {
      const x = -xmax + i * cell;
      const z = -zmax + j * cell;
      const s = heightAt(x, z);
      hs[j * VW + i] = s.h;
      ls[j * VW + i] = s.land;
      is[j * VW + i] = s.italy;
    }

  // Faces → non-indexed geometry (flat-shaded, one colour per triangle).
  const positions = [];
  const colors = [];
  const r = rng(99);
  const cItalyLow = color('#5b44a6');
  const cItalyMid = color('#7a60cc');
  const cItalyHigh = color('#c9bbff');
  const cOtherLow = color('#2c2152');
  const cOtherHigh = color('#43377a');
  const cBeach = color('#9c87ea');
  const cSeabed = color('#140a2c');
  const tmp = new THREE.Color();
  const faceColor = (cx, cz, h, land, it) => {
    if (h < -0.06) tmp.copy(cSeabed);
    else if (it > 0.5) {
      if (h < 0.3) tmp.lerpColors(cItalyLow, cItalyMid, sstep(0.0, 0.3, h));
      else tmp.lerpColors(cItalyMid, cItalyHigh, sstep(0.3, 0.75, h));
    } else tmp.lerpColors(cOtherLow, cOtherHigh, sstep(0.0, 0.7, h));
    if (h > -0.06 && h < 0.05 && land < 0.85) tmp.lerp(cBeach, 0.3);
    tmp.multiplyScalar(0.93 + r() * 0.12);
    const rr = Math.hypot(cx / xmax, cz / zmax) / Math.SQRT2;
    tmp.lerp(bg, sstep(0.38, 0.7, rr));
    return tmp;
  };
  const pushTri = (ax, az, ah, bx, bz, bh, cx, cz, ch, land, it) => {
    positions.push(ax, ah, az, bx, bh, bz, cx, ch, cz);
    const col = faceColor((ax + bx + cx) / 3, (az + bz + cz) / 3, (ah + bh + ch) / 3, land, it);
    for (let k = 0; k < 3; k++) colors.push(col.r, col.g, col.b);
  };
  for (let j = 0; j < GZ; j++)
    for (let i = 0; i < GX; i++) {
      const i00 = j * VW + i;
      const i10 = i00 + 1;
      const i01 = i00 + VW;
      const i11 = i01 + 1;
      const h00 = hs[i00];
      const h10 = hs[i10];
      const h01 = hs[i01];
      const h11 = hs[i11];
      if (Math.max(h00, h10, h01, h11) < -0.01) continue; // all sea: hidden under the water
      const x0 = -xmax + i * cell;
      const z0 = -zmax + j * cell;
      const x1 = x0 + cell;
      const z1 = z0 + cell;
      const land = (ls[i00] + ls[i10] + ls[i01] + ls[i11]) / 4;
      const it = (is[i00] + is[i10] + is[i01] + is[i11]) / 4;
      // Alternate the diagonal for a less gridded low-poly look.
      if ((i + j) % 2) {
        pushTri(x0, z0, h00, x0, z1, h01, x1, z0, h10, land, it);
        pushTri(x1, z0, h10, x0, z1, h01, x1, z1, h11, land, it);
      } else {
        pushTri(x0, z0, h00, x0, z1, h01, x1, z1, h11, land, it);
        pushTri(x0, z0, h00, x1, z1, h11, x1, z0, h10, land, it);
      }
    }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  tg.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  tg.computeVertexNormals();
  const terrain = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  group.add(terrain);

  // Sea
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(xmax * 3, zmax * 3, 1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: {
        uDeep: { value: color('#1d0f42') },
        uSheen: { value: color('#a78bfa') },
        uFog: { value: bg },
        uHalf: { value: new THREE.Vector2(xmax * 1.25, zmax * 1.15) },
        uTime: U.uTime,
      },
      vertexShader: SEA_VERT,
      fragmentShader: SEA_FRAG,
    }),
  );
  group.add(sea);

  // The Arno
  const pv = sites.pontevecchio;
  const arno = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.3).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: color('#2e1d6b'), emissive: color('#3b1d7a'), emissiveIntensity: 0.5 }),
  );
  arno.position.set(pv.x, padH + 0.006, pv.z);
  group.add(arno);

  // Landmarks
  const builders = { colosseum: buildColosseum, duomo: buildDuomo, pontevecchio: buildPonteVecchio };
  const landmarks = [];
  for (const [id, s] of Object.entries(sites)) {
    const lm = builders[id]();
    lm.group.position.set(s.x, padH, s.z);
    lm.group.scale.setScalar(s.scale);
    group.add(lm.group);
    const top = padH + lm.height * s.scale;
    const marker = glowSprite('#e879f9', 0.5, 0.9);
    marker.position.set(s.x, top + 0.3, s.z);
    group.add(marker);
    landmarks.push({
      id,
      mats: lm.mats,
      marker,
      center: new THREE.Vector3(s.x, padH + (lm.height * s.scale) / 2, s.z),
      radius: lm.radius * s.scale,
      hot: 0,
      target: 0,
    });
  }

  // Floating dust motes
  const MN = mobile ? 150 : 260;
  const mp = new Float32Array(MN * 3);
  const mph = new Float32Array(MN);
  const cx = (sites.colosseum.x + sites.duomo.x) / 2;
  const cz = (sites.colosseum.z + sites.duomo.z) / 2;
  for (let i = 0; i < MN; i++) {
    mp[i * 3] = cx + (r() - 0.5) * 14;
    mp[i * 3 + 1] = r() * 5;
    mp[i * 3 + 2] = cz + (r() - 0.5) * 14;
    mph[i] = r() * 100;
  }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  mg.setAttribute('aPhase', new THREE.BufferAttribute(mph, 1));
  const motes = new THREE.Points(
    mg,
    new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uPointScale: U.uPointScale, uColor: { value: color('#f0abfc') } },
      vertexShader: MOTE_VERT,
      fragmentShader: MOTE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  motes.frustumCulled = false;
  group.add(motes);

  const center = new THREE.Vector3(cx, padH, cz);
  const ray = new THREE.Ray();
  const hitPoint = new THREE.Vector3();

  return {
    group,
    center,
    landmarks,
    sites,
    /** Landmark id under a ray (bounding-sphere test, generous for fingers), or null. */
    pick(rayIn) {
      ray.copy(rayIn);
      let best = null;
      let bestD = Infinity;
      for (const l of landmarks) {
        if (ray.intersectSphere({ center: l.center, radius: l.radius * 1.15 }, hitPoint)) {
          const d = hitPoint.distanceTo(ray.origin);
          if (d < bestD) {
            bestD = d;
            best = l.id;
          }
        }
      }
      return best;
    },
    setHot(id) {
      for (const l of landmarks) l.target = l.id === id ? 1 : 0;
    },
    update({ dt, time, motion }) {
      for (const [i, l] of landmarks.entries()) {
        l.hot += (l.target - l.hot) * (1 - Math.exp(-dt * 8));
        for (const m of l.mats) m.emissiveIntensity = 0.12 + l.hot * 0.55;
        const pulse = motion ? 0.5 + 0.5 * Math.sin(time * 2.2 + i * 2.1) : 0.6;
        l.marker.scale.setScalar(0.38 + pulse * 0.14 + l.hot * 0.25);
        l.marker.material.opacity = 0.55 + pulse * 0.3 + l.hot * 0.2;
      }
    },
  };
}
