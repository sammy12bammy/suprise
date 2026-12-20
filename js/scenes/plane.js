// A little low-poly plane built from primitives, flying along the arc at
// t = progress (fraction of the wait elapsed = fraction of great-circle distance).

import * as THREE from 'three';
import { arcPoint, arcTangent } from '../lib/geo.js';
import { U, color, glowSprite, mergeParts, rng, GLSL_ARC } from './shared.js';

const TRAIL_VERT = /* glsl */ `
  ${GLSL_ARC}
  attribute float aOff;
  uniform float uT;
  uniform float uLen;
  uniform float uTime;
  uniform float uOn;
  uniform float uPointScale;
  varying float vA;
  void main() {
    float s = fract(aOff + uTime * 0.3);
    float t = uT - s * uLen;
    vec3 p = arcPos(clamp(t, 0.0, 1.0));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vA = (1.0 - s) * (1.0 - s) * uOn * step(0.0, t);
    gl_PointSize = min(16.0, mix(0.02, 0.005, s) * uPointScale / max(-mv.z, 0.001));
  }
`;
const TRAIL_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0 || vA < 0.01) discard;
    gl_FragColor = vec4(uColor, pow(1.0 - d, 1.6) * vA);
    #include <colorspace_fragment>
  }
`;

function buildPlaneGeometry() {
  const parts = [];
  const add = (geometry, hex, m) => parts.push({ geometry, color: hex, matrix: m });
  const M = () => new THREE.Matrix4();
  // Nose points +Z, up is +Y, wings along X.
  add(new THREE.CylinderGeometry(0.16, 0.2, 1.5, 7).rotateX(Math.PI / 2), '#f3eeff');
  add(new THREE.ConeGeometry(0.16, 0.45, 7).rotateX(Math.PI / 2), '#ffffff', M().makeTranslation(0, 0, 0.975));
  add(new THREE.ConeGeometry(0.2, 0.55, 7).rotateX(-Math.PI / 2), '#ece6ff', M().makeTranslation(0, 0.02, -1.02));
  for (const side of [-1, 1]) {
    // swept wings: build at the root, sweep, then attach
    const wing = new THREE.BoxGeometry(1.1, 0.05, 0.42).translate(side * 0.55, 0, 0);
    const m = M().makeTranslation(0, -0.04, 0.12).multiply(M().makeRotationY(side * 0.32));
    add(wing, '#c4b5fd', m);
    const stab = new THREE.BoxGeometry(0.42, 0.04, 0.2).translate(side * 0.21, 0, 0);
    add(stab, '#c4b5fd', M().makeTranslation(0, 0.05, -0.95).multiply(M().makeRotationY(side * 0.35)));
    add(new THREE.CylinderGeometry(0.085, 0.07, 0.32, 7).rotateX(Math.PI / 2), '#a78bfa', M().makeTranslation(side * 0.5, -0.13, 0.28));
  }
  const fin = new THREE.BoxGeometry(0.045, 0.42, 0.3).translate(0, 0.21, 0);
  add(fin, '#e879f9', M().makeTranslation(0, 0.1, -0.92).multiply(M().makeRotationX(-0.45)));
  return mergeParts(parts);
}

export function createPlane({ arc, mobile }) {
  const { A, B, omega, h } = arc;
  const group = new THREE.Group();
  group.name = 'plane';

  const pivot = new THREE.Group(); // oriented along the arc
  group.add(pivot);
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    emissive: color('#a78bfa'),
    emissiveIntensity: 0.4,
    flatShading: true,
  });
  const body = new THREE.Mesh(buildPlaneGeometry(), mat);
  body.scale.setScalar(0.055);
  pivot.add(body);
  const glow = glowSprite('#e879f9', 0.17, 0.4);
  pivot.add(glow);

  // Contrail
  const TN = mobile ? 26 : 40;
  const off = new Float32Array(TN);
  const r = rng(11);
  for (let i = 0; i < TN; i++) off[i] = i / TN + r() * 0.02;
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TN * 3), 3));
  tg.setAttribute('aOff', new THREE.BufferAttribute(off, 1));
  const trailU = {
    uA: { value: new THREE.Vector3(...A) },
    uB: { value: new THREE.Vector3(...B) },
    uOmega: { value: omega },
    uH: { value: h },
    uT: { value: 0 },
    uLen: { value: 0.07 },
    uOn: { value: 1 },
    uTime: U.uTime,
    uPointScale: U.uPointScale,
    uColor: { value: color('#f0abfc') },
  };
  const trail = new THREE.Points(
    tg,
    new THREE.ShaderMaterial({
      uniforms: trailU,
      vertexShader: TRAIL_VERT,
      fragmentShader: TRAIL_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  trail.frustumCulled = false;
  trail.renderOrder = 5;
  group.add(trail);

  const pos = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const up = new THREE.Vector3();
  const right = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const roll = new THREE.Quaternion();
  const local = new THREE.Vector3(); // plane position in the globe's frame (for camera framing)

  return {
    group,
    local,
    update({ progress, time, motion, visible }) {
      group.visible = visible;
      const t = Math.min(1, Math.max(0, progress));
      const parked = t <= 0 || t >= 1;
      const p = arcPoint(A, B, t, h, omega);
      pos.set(p[0], p[1], p[2]);
      up.copy(pos).normalize();
      if (t >= 1) {
        // Landed: sit on the destination, nose pointing onward along the ground.
        const tg = arcTangent(A, B, 1 - 1e-3, h, omega);
        fwd.set(tg[0], tg[1], tg[2]);
      } else {
        const tg = arcTangent(A, B, t, h, omega);
        fwd.set(tg[0], tg[1], tg[2]);
      }
      if (parked) fwd.addScaledVector(up, -fwd.dot(up)).normalize(); // level on the ground
      // Gentle bob while flying.
      const bob = motion && !parked ? Math.sin(time * 1.6) * 0.004 : 0;
      pos.addScaledVector(up, (parked ? 0.012 : 0.01) + bob);
      local.copy(pos);
      // Orthonormal frame: x = right, y = up, z = forward (nose).
      up.addScaledVector(fwd, -up.dot(fwd)).normalize();
      right.crossVectors(up, fwd).normalize();
      basis.makeBasis(right, up, fwd);
      pivot.position.copy(pos);
      pivot.quaternion.setFromRotationMatrix(basis);
      if (motion && !parked) {
        roll.setFromAxisAngle(fwd.set(0, 0, 1), Math.sin(time * 1.1) * 0.08);
        pivot.quaternion.multiply(roll);
      }
      trailU.uT.value = t;
      trailU.uOn.value = parked ? 0 : 1;
      trail.visible = visible && !parked;
    },
  };
}
