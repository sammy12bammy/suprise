// The 3D side: one renderer, one scene, one camera, one render loop.
// Loaded with a dynamic import from main.js, so if anything here fails the
// page quietly stays a (very nice) text page.
//
// Worlds: 'space' (starfield → globe) and 'italy' (tile → moon → sky → finale).
// Each frame: scroll → target camera (journey.js keyframes) → damped camera →
// scene updates → render. The loop pauses while the tab is hidden.

import * as THREE from 'three';
import { U } from './scenes/shared.js';
import { createStarfield } from './scenes/starfield.js';
import { createGlobe } from './scenes/globe.js';
import { createPlane } from './scenes/plane.js';
import { createItaly, ITALY_BG } from './scenes/italy.js';
import { createMoon } from './scenes/moon.js';
import { createFireworks } from './scenes/finale.js';
import { CameraPath, makeCameraState, smoothstep } from './scroll.js';
import { buildKeyframes } from './journey.js';
import { CONFIG } from './config.js';
import { ROUTE, now, planeProgress, remainingMs } from './lib/time.js';
import { arcPoint, latLngToVec3, slerp, vec3ToLatLng } from './lib/geo.js';
import { on, emit, state } from './lib/events.js';

const D2R = Math.PI / 180;

async function loadMask(url) {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
}

export async function startWorld({ canvas, chapters, isReduced, mobile, finePointer }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: (window.devicePixelRatio || 1) < 1.5,
    alpha: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  const spaceBgA = new THREE.Color('#06030d');
  const spaceBgB = new THREE.Color('#0c0617');
  const italyBg = new THREE.Color(ITALY_BG);
  const clear = new THREE.Color().copy(spaceBgA);
  renderer.setClearColor(clear, 1);

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(italyBg.getHex(), 0);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(55, 1, 0.01, 2000);
  scene.add(camera);

  // Lights: same set in every world (so shaders never recompile on a switch).
  const hemi = new THREE.HemisphereLight(0xd9ccff, 0x2a1450, 1.5);
  const key = new THREE.DirectionalLight(0xf6f0ff, 2.1);
  key.position.set(-6, 10, 5);
  const fill = new THREE.DirectionalLight(0xe879f9, 0.9);
  const fillTarget = new THREE.Object3D();
  fill.position.set(0.6, 0.3, 1);
  fillTarget.position.set(0, 0, -1);
  fill.target = fillTarget;
  camera.add(fill, fillTarget);
  scene.add(hemi, key);

  // Assets (the masks are tiny PNGs next to the page).
  const [landMask, italyMask] = await Promise.all([
    loadMask(new URL('../assets/land-mask.png', import.meta.url).href).catch(() => null),
    loadMask(new URL('../assets/italy-mask.png', import.meta.url).href).catch(() => null),
  ]);

  // ── Scenes ────────────────────────────────────────────────────────────────
  const stars = createStarfield({ mobile });
  scene.add(stars.root, stars.near);
  const globe = createGlobe({ landMask, mobile, route: ROUTE });
  scene.add(globe.root);
  const plane = createPlane({ arc: globe.arc, mobile });
  globe.spin.add(plane.group);
  const italy = createItaly({ mask: italyMask, mobile });
  scene.add(italy.group);
  const moonPos = italy.center.clone().add(new THREE.Vector3(6, 12.5, -26));
  const moon = createMoon({ position: moonPos, radius: 3.6 });
  scene.add(moon.group);
  const fireworks = createFireworks({ mobile });
  scene.add(fireworks.group);

  const worlds = {
    space: [globe.root, stars.near],
    italy: [italy.group, moon.group],
  };

  // ── Camera path ──────────────────────────────────────────────────────────
  const path = new CameraPath(chapters);
  const arcMidLL = vec3ToLatLng(slerp(globe.arc.A, globe.arc.B, 0.5));
  const geometryForPath = {
    focusYaw: globe.yawFor(arcMidLL.lng),
    arcMid: slerp(globe.arc.A, globe.arc.B, 0.5),
    italy: latLngToVec3(CONFIG.PLACES[ROUTE.italy].lat, CONFIG.PLACES[ROUTE.italy].lng),
    tile: italy.center.toArray(),
    moon: moonPos.toArray(),
    plane: [0, 1, 0],
  };
  let kfProgress = -1;
  function rebuildPath() {
    const { A, B, omega, h } = globe.arc;
    kfProgress = progress;
    geometryForPath.plane = arcPoint(A, B, progress, h, omega);
    path.setKeyframes(buildKeyframes({ aspect: W / H, ...geometryForPath }));
  }

  let dirty = true; // reduced motion renders only when this is set
  const target = makeCameraState();
  const cur = { world: null, pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 55, focus: 0 };
  const tPos = new THREE.Vector3();
  const tLook = new THREE.Vector3();

  // ── Globe labels (HTML, projected from 3D) ───────────────────────────────
  const labelHost = document.getElementById('geo-labels');
  const LABEL_STYLE = {
    boulder: { side: 'left', dy: 12 },
    rome: { side: 'right', dy: 10 },
    florence: { side: 'right', dy: -10 },
  };
  const labels = globe.pins.map((p) => {
    const el = document.createElement('div');
    const st = LABEL_STYLE[p.id] || { side: 'right', dy: 0 };
    el.className = `geo-label${st.side === 'left' ? ' geo-label--left' : ''}`;
    el.textContent = p.label;
    labelHost.appendChild(el);
    return { ...p, el, st, x: -1, y: -1, shown: false };
  });
  const wv = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  function updateLabels(show, w, h) {
    for (const l of labels) {
      let vis = show;
      if (vis) {
        wv.copy(l.local).applyMatrix4(globe.spin.matrixWorld);
        toCam.subVectors(camera.position, wv).normalize();
        const facing = (wv.x * toCam.x + wv.y * toCam.y + wv.z * toCam.z) / (wv.length() || 1);
        wv.project(camera);
        vis = facing > 0.25 && wv.z < 1;
        if (vis) {
          const x = Math.round((wv.x * 0.5 + 0.5) * w);
          const y = Math.round((-wv.y * 0.5 + 0.5) * h);
          if (x !== l.x || y !== l.y) {
            l.x = x;
            l.y = y;
            // Flip to the other side rather than run off the edge of a narrow screen.
            l.w = l.w || l.el.offsetWidth || 90;
            let side = l.st.side;
            if (side === 'left' && x - l.w - 8 < 4) side = 'right';
            else if (side === 'right' && x + l.w + 8 > w - 4) side = 'left';
            l.el.classList.toggle('geo-label--left', side === 'left');
            const tx = side === 'left' ? `translate(calc(-100% - 4px), -50%)` : 'translate(4px, -50%)';
            l.el.style.transform = `translate3d(${x}px, ${y + l.st.dy}px, 0) ${tx}`;
          }
        }
      }
      if (vis !== l.shown) {
        l.shown = vis;
        l.el.classList.toggle('is-visible', vis);
      }
    }
  }

  // ── Sizing ───────────────────────────────────────────────────────────────
  let W = 0;
  let H = 0;
  function resize(force = false) {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    // Ignore the mobile URL bar sliding in and out (small height-only changes).
    if (!force && w === W && Math.abs(h - H) < 140) return;
    W = w;
    H = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    U.uPixelRatio.value = renderer.getPixelRatio();
    // Short phones: a smaller moon so it fits between the caption and the clocks.
    moon.group.scale.setScalar(w < h ? (h < 720 ? 0.62 : 0.9) : 1);
    relayout();
  }
  let maxScroll = 1;
  function relayout() {
    chapters.layout();
    rebuildPath();
    maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    dirty = true;
  }

  // ── Interaction: landmark hover / tap ────────────────────────────────────
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pointer = { x: 0, y: 0 };
  let hoverId = null;
  let down = null;
  const canPick = () => cur.world === 'italy' && chapters.active === 'italy';
  function pickAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return italy.pick(raycaster.ray);
  }
  function setHover(id) {
    if (id === hoverId) return;
    hoverId = id;
    italy.setHot(id);
    canvas.style.cursor = id ? 'pointer' : '';
    emit('landmark-hover', { id, from: '3d' });
    dirty = true;
  }
  window.addEventListener(
    'pointermove',
    (e) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
      if (e.pointerType === 'mouse') setHover(e.target === canvas && canPick() ? pickAt(e.clientX, e.clientY) : null);
    },
    { passive: true },
  );
  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || down.id !== e.pointerId) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 600;
    down = null;
    if (moved < 10 && quick && canPick()) {
      const id = pickAt(e.clientX, e.clientY);
      if (id) emit('landmark', { id });
    }
  });
  canvas.addEventListener('pointercancel', () => (down = null));
  on('landmark-hover', ({ id, from }) => {
    if (from === 'chip') {
      italy.setHot(id);
      dirty = true;
    }
  });

  // ── Live data ────────────────────────────────────────────────────────────
  let progress = planeProgress(now());
  globe.setSun(now());
  moon.setTime(now());
  let lastAstro = 0;
  on('tick', ({ now: t, progress: p }) => {
    progress = p;
    if (Math.abs(progress - kfProgress) > 0.001) rebuildPath();
    if (t - lastAstro > 10000) {
      lastAstro = t;
      globe.setSun(t);
      moon.setTime(t);
    }
    if (isReduced()) dirty = true;
  });
  let celebrating = state.celebrated;
  on('celebrate', () => {
    celebrating = true;
    if (!isReduced()) fireworks.show();
  });
  if (celebrating && !isReduced()) fireworks.show();

  // ── World switching ──────────────────────────────────────────────────────
  function setWorld(name) {
    cur.world = name;
    for (const [w, objs] of Object.entries(worlds)) for (const o of objs) o.visible = w === name;
    fog.density = name === 'italy' ? 0.045 : 0;
    if (name !== 'italy') setHover(null);
  }

  // Compile every shader up front (all groups visible), so the first
  // world switch doesn't hitch.
  for (const objs of Object.values(worlds)) for (const o of objs) o.visible = true;
  resize(true);
  chapters.update(window.scrollY);
  renderer.compile(scene, camera);

  const veilEl = document.getElementById('veil');
  let veilShown = -1;
  let transientVeil = 0;
  let lastSy = -1;
  let time = 0;
  let raf = 0;
  let last = performance.now();
  let perfT = 0;
  let perfFrames = 0;
  let perfWarmup = 3;

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
    last = t;
    const motion = !isReduced();
    if (motion) time += dt;
    U.uTime.value = time;

    const sy = window.scrollY;
    if (sy !== lastSy) {
      lastSy = sy;
      dirty = true;
    }
    chapters.update(sy);

    // Target camera: the scripted path, or a still "rest" view per chapter.
    if (motion) path.sample(sy, target);
    else path.rest(chapters.active, target);
    tPos.fromArray(target.pos);
    tLook.fromArray(target.look);

    let moved = false;
    if (cur.world !== target.world) {
      // Hide the cut under the veil (but not on the very first frame).
      transientVeil = motion && cur.world !== null ? 1 : 0;
      setWorld(target.world);
      cur.pos.copy(tPos);
      cur.look.copy(tLook);
      cur.fov = target.fov;
      cur.focus = target.focus;
      moved = true;
    } else if (motion) {
      const k = 1 - Math.exp(-dt * 3.4);
      const before = cur.pos.x + cur.pos.y + cur.pos.z + cur.look.x + cur.look.y + cur.look.z;
      cur.pos.lerp(tPos, k);
      cur.look.lerp(tLook, k);
      cur.fov += (target.fov - cur.fov) * k;
      cur.focus += (target.focus - cur.focus) * k;
      moved = Math.abs(before - (cur.pos.x + cur.pos.y + cur.pos.z + cur.look.x + cur.look.y + cur.look.z)) > 1e-5;
    } else {
      moved = !cur.pos.equals(tPos) || !cur.look.equals(tLook);
      cur.pos.copy(tPos);
      cur.look.copy(tLook);
      cur.fov = target.fov;
      cur.focus = target.focus;
    }
    camera.position.copy(cur.pos);
    camera.lookAt(cur.look);
    if (Math.abs(camera.fov - cur.fov) > 1e-3) {
      camera.fov = cur.fov;
      camera.updateProjectionMatrix();
    }
    U.uPointScale.value = (H * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * D2R) / 2));

    // Veil over the world switch.
    const veil = Math.max(motion ? path.veil(sy) : 0, transientVeil);
    transientVeil = Math.max(0, transientVeil - dt * 1.8);
    const vq = Math.round(veil * 100) / 100;
    if (vq !== veilShown) {
      veilShown = vq;
      veilEl.style.opacity = String(vq);
    }

    // Warmer, closer sky as you scroll down.
    const warmth = Math.min(1, sy / maxScroll);
    if (cur.world === 'italy') clear.copy(italyBg);
    else clear.lerpColors(spaceBgA, spaceBgB, warmth);
    renderer.setClearColor(clear, 1);

    // Scenes
    const flightP = chapters.raw('flight');
    stars.update({ dt, time, camera, pointer, motion, finePointer, warmth });
    if (cur.world === 'space') {
      const draw = motion ? smoothstep((flightP - 0.1) / 0.36) : flightP > -0.5 ? 1 : 0;
      globe.update({ dt, motion, focus: cur.focus, focusYaw: geometryForPath.focusYaw, draw, progress });
      // The plane appears once the arc has drawn past it (and stays when landed).
      plane.update({ progress, time, motion, visible: draw >= Math.min(0.999, Math.max(0.02, progress)) });
      updateLabels(cur.focus > 0.6 && (chapters.active === 'flight' || chapters.active === 'home'), W, H);
    } else {
      updateLabels(false, W, H);
      italy.update({ dt, time, motion });
      moon.update({ camera });
    }
    if (celebrating && motion) {
      if ((chapters.active === 'finale' || chapters.active === 'home') && remainingMs() <= 0) fireworks.ambient();
    }
    fireworks.update({ dt, camera });

    // Adaptive resolution: if we're consistently slow, render fewer pixels.
    if (motion) {
      perfT += dt;
      perfFrames++;
      if (perfT > 2) {
        const fps = perfFrames / perfT;
        if (perfWarmup > 0) perfWarmup--;
        else if (fps < 42 && dpr > 1) {
          dpr = Math.max(1, dpr - 0.25);
          renderer.setPixelRatio(dpr);
          resize(true);
        }
        perfT = 0;
        perfFrames = 0;
      }
    }

    // Reduced motion: only render when something actually changed.
    if (!motion && !dirty && !moved) return;
    dirty = false;
    renderer.render(scene, camera);
    if (!document.documentElement.classList.contains('gl-ready')) document.documentElement.classList.add('gl-ready');
  }

  function start() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  let resizeQueued = false;
  window.addEventListener('resize', () => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeQueued = false;
      resize();
    });
  });
  if (window.ResizeObserver) {
    // Content height changes (fonts, the finale reveal) move the keyframe anchors.
    let roQueued = false;
    new ResizeObserver(() => {
      if (roQueued) return;
      roQueued = true;
      requestAnimationFrame(() => {
        roQueued = false;
        relayout();
      });
    }).observe(document.getElementById('story'));
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    stop();
    document.documentElement.classList.add('no-webgl');
    chapters.layout();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    document.documentElement.classList.remove('no-webgl');
    chapters.layout();
    resize(true);
    if (!document.hidden) start();
  });
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener?.('change', () => (dirty = true));

  if (!document.hidden) start();
  return { renderer, scene, camera };
}
