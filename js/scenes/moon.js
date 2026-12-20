// Tonight's real moon. The lit side is computed from the synodic month:
// at phase fraction f the sun sits at elongation 2πf from the viewer's line of
// sight, so the shader shows exactly the crescent/gibbous we'd see outside.
// Maria are painted roughly where they are on the real near side.

import * as THREE from 'three';
import { moonPhase } from '../lib/astro.js';
import { color, glowSprite } from './shared.js';

const VERT = /* glsl */ `
  varying vec3 vN;   // object-space normal (for surface features)
  varying vec3 vWN;  // world normal (for lighting)
  varying vec3 vWP;
  void main() {
    vN = normal;
    vWN = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWP = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAG = /* glsl */ `
  uniform vec3 uLight;
  uniform vec3 uLit;
  uniform vec3 uMare;
  uniform vec3 uDark;
  uniform vec3 uRim;
  varying vec3 vN;
  varying vec3 vWN;
  varying vec3 vWP;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i + vec3(0, 0, 0)), hash(i + vec3(1, 0, 0)), f.x),
                   mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
                   mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float blob(vec3 n, vec3 c, float r) {
    return smoothstep(r, r * 0.25, distance(n, normalize(c)));
  }
  void main() {
    vec3 n = normalize(vN);
    // Near side faces +z. Rough maria: Imbrium, Serenitatis, Tranquillitatis,
    // Crisium, Procellarum, Nubium, Fecunditatis.
    float m = 0.0;
    m = max(m, blob(n, vec3(-0.3, 0.55, 0.78), 0.33));
    m = max(m, blob(n, vec3(0.25, 0.45, 0.86), 0.22));
    m = max(m, blob(n, vec3(0.42, 0.15, 0.9), 0.25));
    m = max(m, blob(n, vec3(0.78, 0.3, 0.55), 0.14));
    m = max(m, blob(n, vec3(-0.65, 0.15, 0.74), 0.38));
    m = max(m, blob(n, vec3(-0.15, -0.35, 0.92), 0.2));
    m = max(m, blob(n, vec3(0.62, -0.2, 0.76), 0.16));
    float grain = noise(n * 9.0) * 0.6 + noise(n * 23.0) * 0.4;
    m *= 0.55 + 0.45 * grain;
    float crater = smoothstep(0.78, 0.92, noise(n * 16.0 + 3.0)) * 0.35;
    vec3 albedo = mix(uLit, uMare, clamp(m, 0.0, 1.0));
    albedo *= 0.9 + 0.2 * grain - crater * 0.4;

    float ndl = dot(normalize(vWN), uLight);
    float lit = smoothstep(-0.03, 0.12, ndl);
    vec3 col = mix(uDark, albedo, lit);
    // Earthshine on the dark side, and a soft lavender rim.
    vec3 V = normalize(cameraPosition - vWP);
    float fr = 1.0 - max(dot(normalize(vWN), V), 0.0);
    col += uRim * pow(fr, 3.0) * 0.35;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createMoon({ position, radius = 3 }) {
  const group = new THREE.Group();
  group.name = 'moon';
  group.position.copy(position);
  const uLight = { value: new THREE.Vector3(1, 0, 0) };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 64, 48),
    new THREE.ShaderMaterial({
      uniforms: {
        uLight,
        uLit: { value: color('#f3eeff') },
        uMare: { value: color('#ada0e0') },
        uDark: { value: color('#1a1036') },
        uRim: { value: color('#a78bfa') },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      fog: false,
    }),
  );
  group.add(mesh);
  const halo = glowSprite('#c4b5fd', radius * 6.5, 0.32);
  halo.renderOrder = -4;
  group.add(halo);

  let fraction = 0.25;
  const toCam = new THREE.Vector3();
  const right = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);

  return {
    group,
    mesh,
    setTime(ms) {
      const p = moonPhase(ms);
      fraction = p.fraction;
      halo.material.opacity = 0.12 + 0.3 * p.illumination;
    },
    update({ camera }) {
      // Keep the near side facing the viewer (it does in real life, too).
      toCam.subVectors(camera.position, group.position).normalize();
      mesh.lookAt(camera.position);
      // Sun direction: new moon → behind the moon; full → behind the viewer;
      // waxing → lit on the right (as seen from the northern hemisphere).
      right.crossVectors(toCam, worldUp).multiplyScalar(-1).normalize();
      const th = fraction * Math.PI * 2;
      uLight.value.copy(toCam).multiplyScalar(-Math.cos(th)).addScaledVector(right, Math.sin(th)).normalize();
    },
  };
}
