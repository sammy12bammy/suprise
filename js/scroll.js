// Scroll → per-chapter progress, reveals, and the camera keyframe path.
//
// Every <section class="chapter"> has a sticky .stage. A chapter's progress p
// runs 0 → 1 while its stage is pinned. Keyframes are anchored to
// [chapterId, p], so the camera script survives any change in section heights.

const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smoothstep = (x) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

export class Chapters {
  constructor(sectionEls) {
    this.list = [...sectionEls].map((el) => ({
      id: el.dataset.chapter,
      el,
      stage: el.querySelector('.stage'),
      reveals: [...el.querySelectorAll('[data-reveal]')].map((r) => {
        const [a, b] = r.dataset.reveal.split(',').map(Number);
        return { el: r, a, b, shown: null };
      }),
      top: 0,
      span: 1,
      p: 0,
      raw: 0,
    }));
    this.byId = Object.fromEntries(this.list.map((c) => [c.id, c]));
    this.active = this.list[0]?.id;
    this.vh = window.innerHeight;
    this.scrollY = -1;
    this.listeners = new Set();
    this.layout();
  }

  layout() {
    this.vh = window.innerHeight;
    const sy = window.scrollY;
    for (const c of this.list) {
      // A stage taller than the viewport sticks with its bottom edge visible instead
      // of trapping content off-screen (tiny phones, big text settings).
      c.stage.style.top = '0px';
      const h = c.stage.offsetHeight;
      c.stage.style.top = `${Math.min(0, this.vh - h)}px`;
      c.top = c.el.getBoundingClientRect().top + sy;
      c.span = Math.max(1, c.el.offsetHeight - Math.max(h, this.vh));
    }
    this.scrollY = -1; // force the next update
  }

  /** Global scroll position (px) for a chapter progress value. */
  px(id, p) {
    const c = this.byId[id];
    return c ? c.top + p * c.span : 0;
  }

  progress(id) {
    return this.byId[id]?.p ?? 0;
  }

  raw(id) {
    return this.byId[id]?.raw ?? 0;
  }

  onChange(fn) {
    this.listeners.add(fn);
  }

  update(scrollY = window.scrollY) {
    if (scrollY === this.scrollY) return false;
    this.scrollY = scrollY;
    const probe = scrollY + this.vh * 0.5;
    let active = this.list[0].id;
    for (const c of this.list) {
      c.raw = (scrollY - c.top) / c.span;
      c.p = clamp01(c.raw);
      if (probe >= c.top) active = c.id;
      for (const r of c.reveals) {
        const show = c.raw >= r.a && c.raw <= r.b;
        if (show !== r.shown) {
          r.shown = show;
          r.el.classList.toggle('is-shown', show);
        }
      }
    }
    if (active !== this.active) {
      this.active = active;
      for (const fn of this.listeners) fn(active);
    }
    return true;
  }
}

/**
 * Keyframes: { at: [chapterId, p], world, pos: [x,y,z], look: [x,y,z], fov, focus?, rest?, veil? }
 *   world  – which set of 3D groups is shown ('space' | 'italy' | …future worlds)
 *   focus  – 0..1, how much the globe stops spinning and turns to face the arc
 *   rest   – the single static view used for this chapter under reduced motion
 *   veil   – on the first keyframe of a new world: [[chapter, p], [chapter, p]] range
 *            over which the fade overlay rises to 1 (at this keyframe) and falls again
 * Between two keyframes of the same world the camera eases with smoothstep.
 * Across a world change the target holds, then cuts at the switch keyframe (under the veil).
 */
export class CameraPath {
  constructor(chapters) {
    this.chapters = chapters;
    this.kfs = [];
  }

  setKeyframes(list) {
    const ch = this.chapters;
    this.kfs = list
      .map((k) => ({
        ...k,
        s: ch.px(k.at[0], k.at[1]),
        veilPx: k.veil ? [ch.px(k.veil[0][0], k.veil[0][1]), ch.px(k.veil[1][0], k.veil[1][1])] : null,
      }))
      .sort((a, b) => a.s - b.s);
  }

  /** Writes the target camera state for a scroll position into `out`. */
  sample(scrollY, out) {
    const k = this.kfs;
    const n = k.length;
    if (!n) return out;
    if (scrollY <= k[0].s) return assign(out, k[0], k[0], 0);
    if (scrollY >= k[n - 1].s) return assign(out, k[n - 1], k[n - 1], 0);
    let i = 0;
    while (i < n - 2 && scrollY >= k[i + 1].s) i++;
    const a = k[i];
    const b = k[i + 1];
    if (a.world !== b.world) return assign(out, a, a, 0);
    const t = smoothstep((scrollY - a.s) / Math.max(1, b.s - a.s));
    return assign(out, a, b, t);
  }

  /** The reduced-motion view for a chapter: its `rest` keyframe (or the nearest one). */
  rest(chapterId, out) {
    const k = this.kfs.find((f) => f.rest && f.at[0] === chapterId) || this.kfs.find((f) => f.at[0] === chapterId) || this.kfs[0];
    return assign(out, k, k, 0);
  }

  /** 0..1 opacity of the world-switch veil at a scroll position. */
  veil(scrollY) {
    let v = 0;
    for (const k of this.kfs) {
      if (!k.veilPx) continue;
      const [from, to] = k.veilPx;
      if (scrollY <= from || scrollY >= to) continue;
      const x = scrollY < k.s ? (scrollY - from) / Math.max(1, k.s - from) : (to - scrollY) / Math.max(1, to - k.s);
      v = Math.max(v, smoothstep(x));
    }
    return v;
  }
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function assign(out, a, b, t) {
  out.world = t < 1 ? a.world : b.world;
  out.pos[0] = lerp(a.pos[0], b.pos[0], t);
  out.pos[1] = lerp(a.pos[1], b.pos[1], t);
  out.pos[2] = lerp(a.pos[2], b.pos[2], t);
  out.look[0] = lerp(a.look[0], b.look[0], t);
  out.look[1] = lerp(a.look[1], b.look[1], t);
  out.look[2] = lerp(a.look[2], b.look[2], t);
  out.fov = lerp(a.fov ?? 50, b.fov ?? 50, t);
  out.focus = lerp(a.focus ?? 0, b.focus ?? 0, t);
  return out;
}

export function makeCameraState() {
  return { world: 'space', pos: [0, 0, 10], look: [0, 0, 0], fov: 50, focus: 0 };
}
