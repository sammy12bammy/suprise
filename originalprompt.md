# Build Prompt: Long-Distance Countdown Website (Boulder ↔ Rome/Florence)

## 0. Your job

Build a **fully static, single-page, scroll-driven 3D website** as a gift for my girlfriend, who is studying abroad in **Rome and Florence**. I live in **Boulder, Colorado**. We are both computer science majors. The site counts down to the next time we see each other: **April 9, 2027 at 09:00 UTC**.

The site is one continuous scrolling journey: a purple starfield, a globe with a glowing arc between Boulder and Italy, a little plane showing how far along we are, her Italy in low-poly 3D, a "git log" terminal of our story, and a finale that fires when the countdown hits zero.

**Tone, in priority order: funny → romantic → nerdy.** Funny is the main voice and the thing she should laugh at first. Romantic is the heart, shown in quieter, sincere moments between jokes. Nerdy is the seasoning, in the details only we'd appreciate. When time is tight, protect the funny and romantic copy first.

**Favorite color: purple.** The whole palette is purple.

---

## 1. Hard constraints

- **100% static.** No server, no database, no build step required to run, no API keys, no analytics, no external network requests at runtime. It must work by opening `index.html` through any static file server, and deploy to **GitHub Pages** (project-page subpaths included) or any free static host.
- **Stack:** plain HTML, CSS, and JavaScript (ES modules) with **three.js**. No frameworks, no bundler.
- **Vendor three.js** into `/vendor/` (the module build) and load it with an import map using relative paths. Do not depend on a CDN at runtime.
- **Relative paths only** (`./js/main.js`, never `/js/main.js`) so it works under `https://user.github.io/repo-name/`.
- Include an empty `.nojekyll` file at the repo root.
- **Single canvas, scroll-driven.** One fixed full-viewport `<canvas>` behind scrollable HTML sections. No page navigation, no router.
- **Mobile first.** She will most likely open this on her phone. Target a smooth 60fps on a mid-range phone. Cap `devicePixelRatio` at 2, keep particle counts modest, and avoid post-processing passes (fake glow with additive-blended sprites and shader rim lighting instead of bloom).
- **Accessibility and resilience:**
  - Respect `prefers-reduced-motion` (no camera flights, no constant motion; show static states).
  - The countdown must be real DOM text, not canvas-only, with a sensible `aria-label` (don't use `aria-live` on a per-second ticker).
  - If WebGL is unavailable or fails, the page must still work as a styled text page: countdown, clocks, terminal, and finale all still function.
  - Pause the render loop when the tab is hidden.

---

## 2. Facts and config

Put everything personal in `js/config.js` and `js/content.js` so I can edit without touching logic. **Do not invent personal facts about us.** Where I have not provided content, use clearly marked `TODO:` placeholders that still look good on screen, plus sample jokes labeled as sample copy.

```js
// js/config.js
export const CONFIG = {
  // The reunion moment. Always compute from this UTC instant, never from local time.
  TARGET_UTC: '2027-04-09T09:00:00Z',

  // TODO: the moment the plane "takes off" (the day the countdown starts).
  // Plane progress = (now - PLANE_START) / (TARGET - PLANE_START), clamped 0..1.
  PLANE_START_UTC: '2026-12-20T00:00:00Z',

  // TODO: which way the plane flies. 'boulder->rome' or 'rome->boulder'.
  PLANE_DIRECTION: 'boulder->rome',

  HIS_NAME: 'TODO: my name',
  HER_NAME: 'TODO: her name',

  PLACES: {
    boulder:  { label: 'Boulder, CO',  lat: 40.0150, lng: -105.2705, tz: 'America/Denver' },
    rome:     { label: 'Rome',         lat: 41.9028, lng:   12.4964, tz: 'Europe/Rome' },
    florence: { label: 'Florence',     lat: 43.7696, lng:   11.2558, tz: 'Europe/Rome' },
  },

  // Which Italian city the arc lands on. Both cities still get pins.
  ARC_DESTINATION: 'rome',
};
```

**Time zone notes (use `Intl.DateTimeFormat`, never hardcode offsets):** on the target date, Rome is on CEST (UTC+2) and Boulder is on MDT (UTC-6), so 09:00 UTC is **11:00 in Rome** and **3:00 AM in Boulder**. That's a built-in joke. Surface it in the copy and compute it dynamically.

**Dev-only time override:** support `?now=2027-04-08T08:59:50Z` in the URL to fake "now" for testing the countdown, plane position, and finale. This is a developer tool, not a feature. Don't advertise it on the page; mention it only in the README.

---

## 3. Visual direction

- **Palette (CSS variables, adjust if it looks better):**
  - `--bg-deep: #0a0612` (near-black violet)
  - `--bg-mid: #160b2e`
  - `--purple-600: #7c3aed`
  - `--purple-400: #a78bfa`
  - `--purple-200: #ddd6fe`
  - `--magenta-glow: #e879f9` (sparingly, for highlights)
  - `--text: #f3eeff`, `--text-dim: #b8a9d9`
- **Typography:** system font stack for body; `ui-monospace, SFMono-Regular, Menlo, monospace` for terminal and nerdy readouts. No webfonts, no external requests. Big, confident countdown numerals with a soft purple glow (text-shadow).
- **Feel:** a dreamy night sky that gets a little warmer and closer as you scroll. Generous whitespace, short lines of copy, one idea per screen. No clutter, no cookie-cutter template look.
- Use damped (lerped) camera motion and smoothstep easing so scrolling feels buttery, never jumpy.

---

## 4. The scroll journey (section by section)

Layout: a fixed canvas, plus a sequence of HTML sections, each roughly 100–150vh tall, with content sticking in view while the 3D camera moves between keyframes driven by scroll progress.

### Section 1: Hero / Countdown *(funny leads)*
- Purple starfield (a few thousand points, subtle twinkle, slow drift, pointer parallax on desktop and gyroscope-free subtle drift on mobile).
- Large live countdown: **DD : HH : MM : SS**, computed from `TARGET_UTC` and `Date.now()` (or the `?now` override). Ticks every second. When the browser tab is backgrounded, recompute from the clock on return (don't accumulate drift).
- Funny eyebrow and subtitle copy. Sample voice (labeled in code as `SAMPLE`, replace freely):
  - "A highly scientific countdown, commissioned by one (1) boyfriend."
  - "Estimated time until I can steal your fries in person."
  - Under the numbers: "That's 9,000-ish km of buffering."
- A "scroll" hint that is also a joke (e.g. "Keep scrolling. It won't make the time go faster, but I tried.").

### Section 2: The Globe + Plane *(funny → nerdy)*
- Camera flies from the starfield to a **purple dotted globe**: land rendered as dots sampled from a low-res land mask (see §6), ocean dark violet, a fresnel **atmosphere glow** around the rim. Subtle slow rotation, which pauses while the camera is focused on the arc.
- **Day/night shading** based on the real current UTC time (low-precision solar position is fine): the night side is darker with tiny city-light flecks optional. This quietly shows who is in daylight right now.
- **Pins:** glowing pulsing pins at Boulder, Rome, and Florence (Rome and Florence are close together, so label them cleanly and avoid overlap; labels are HTML overlays projected from 3D).
- **The arc:** a great-circle arc between Boulder and `ARC_DESTINATION`, lifted above the surface with a sine curve. It draws itself in as you scroll into the section. Soft particles flow along it continuously.
- **The plane:** a small low-poly plane built from primitives (no model files), glowing slightly, oriented along the arc tangent, leaving a fading particle trail. Its position along the arc is `progress` from §2 config. It should gently bob.
  - Overlay a readout: "**NN.N% of the way there**" and "**≈ X km (Y mi) to go**" where the distance is `total great-circle distance × (1 − progress)`, computed with the haversine formula in `geo.js`.
  - Funny status line, e.g. "Status: in transit (emotionally)." Make it change slightly with progress ranges (just started / halfway / almost there / landing), with sample jokes for each.
- If `progress >= 1`, the plane has landed: park it at the destination and swap the readout to a landed message.

### Section 3: Her Italy *(romantic leads)*
- Camera dives from the globe down to a stylized low-poly Italy tile: soft purple terrain, a gentle fog, floating dust motes.
- Three **procedural low-poly landmarks** built from three.js primitives (no downloaded models):
  1. **Colosseum** (Rome): ring of arches via instanced geometry.
  2. **Duomo / Brunelleschi's dome** (Florence).
  3. **Ponte Vecchio** (Florence).
- Each landmark is tappable/hoverable and opens a small note card with text from `content.js` (`TODO` placeholders: a memory, a plan for when I visit, or something sweet). Subtle glow on hover/tap, and a hint that they're clickable.
- Copy here is sincere and short. This is the first place the tone softens.

### Section 4: Same Moon, Two Clocks *(romantic + nerdy)*
- Two live clocks side by side: **Boulder** and **Rome** (`Intl.DateTimeFormat` with each `tz`), each with a day/night indicator (sun/moon icon, or "probably asleep" / "probably awake" copy, which is a good place for a joke about the 8-hour time difference).
- A 3D **moon sphere** lit to show **tonight's real moon phase**, computed from the synodic month (29.530588853 days) against a known new-moon epoch (e.g. 2000-01-06 18:14 UTC). Caption it with something romantic, like "We're under the same moon."
- Also show the **time difference** and, once, the time the reunion happens in both zones ("11:00 in Rome / 3:00 AM in Boulder. Yes, I will be awake.").

### Section 5: Terminal: `git log` *(nerdy, with funny commit messages)*
- A faux terminal window (purple-themed, monospace, window chrome with three dots). Prompt style: `HIS_NAME@boulder:~/us (main)$`.
- On scrolling into view, it auto-types `git log` and prints the commits from `content.js`, newest first, in realistic `git log` format:
  ```
  commit 3f9a1c2 (HEAD -> main, tag: reunion-v1.0)
  Author: <HIS_NAME> <you@boulder>
  Date:   <date>

      <message>
  ```
  Hashes may be fake but should look real (7+ hex chars, generated deterministically from the message so they're stable between loads).
- It's a **real input field**: the visitor can type commands and press Enter. Implement a **command registry** (`commands = { 'git log': fn, ... }`) so adding a new command later is a one-entry change. **For now, implement only `git log`.** Anything else prints a friendly, funny error in bash style, e.g. `bash: foo: command not found (more commands arriving… eventually, like our flights)`.
- On mobile, show a tappable "run `git log`" chip so she doesn't have to fight the keyboard.
- Commit content is in `content.js` as an array of `{ date, message }` objects. Ship ~6 `SAMPLE` commits in the intended tone order (a couple funny, a couple romantic, one nerdy), clearly marked so I can replace them with our real history. The final commit is a pending one, e.g. `WIP: reunion (April 9)`.

### Section 6: Finale *(romantic + funny)*
- **Before the target time:** a calm "not yet" state with a short, funny, loving message (e.g. "Nothing to see here yet. Go away. (Come back later. Don't go away.)").
- **At or after the target time:** the page transitions to a reveal: purple fireworks / confetti burst (particle system, no libraries), the countdown shows `00:00:00:00`, and my message from `content.js` fades in. The state flips live if she is on the page when the timer hits zero, and also applies on load if the time has passed.
- Note: this is client-side time gating only, so the message text is visible in the source. That's fine for this project.

---

## 5. Copy guidelines

- **Funny:** deadpan, affectionate, self-deprecating, CS-flavored but understandable to non-CS people too. One-liners, not paragraphs. Never mean.
- **Romantic:** short, sincere, specific. Let silence do work. Avoid clichés where possible.
- **Nerdy:** details she'll notice: haversine, hashes, UTC, time zones, moon phase math. The site should reward curiosity without requiring it.
- All user-facing strings live in `content.js` (or `config.js`), not buried in rendering code.

---

## 6. Technical spec

### Suggested file structure
```
/
├─ index.html
├─ .nojekyll
├─ README.md
├─ css/
│  └─ styles.css
├─ js/
│  ├─ main.js                // bootstrap, render loop, resize, visibility pause
│  ├─ config.js
│  ├─ content.js             // all copy: commits, landmark notes, finale message, sample jokes
│  ├─ scroll.js              // scroll progress → per-section t + camera keyframes (damped)
│  ├─ scenes/
│  │  ├─ starfield.js
│  │  ├─ globe.js            // dotted globe, atmosphere, pins, arc, day/night
│  │  ├─ plane.js            // low-poly plane, trail, position on arc
│  │  ├─ italy.js            // terrain tile + 3 landmarks + hotspots
│  │  ├─ moon.js
│  │  └─ finale.js           // fireworks/confetti
│  ├─ ui/
│  │  ├─ countdown.js
│  │  ├─ clocks.js
│  │  └─ terminal.js         // command registry, git log renderer
│  └─ lib/
│     ├─ geo.js              // latLngToVec3, great-circle slerp arc, haversine
│     └─ astro.js            // low-precision sun position, moon phase
├─ vendor/
│  └─ three.module.js        // vendored, version pinned (note version in README)
└─ assets/
   └─ land-mask.png          // ~256×128 equirectangular land/ocean mask, public domain
```

### Implementation notes
- **Land mask:** derive a low-res equirectangular land/ocean bitmap from public-domain Natural Earth data and commit it to `assets/`. Sample it on a lat/lng grid to place dots (use `InstancedMesh` or a single `Points` object). If you cannot obtain real data in your environment, stop and tell me rather than faking a world map with noise.
- **Arc:** slerp between the two unit vectors, then scale radius by `1 + h·sin(πt)` for altitude. Reuse the same function to place the plane and to orient it (tangent from `t` and `t+ε`).
- **Scroll system:** compute normalized progress per section, drive a camera path of keyframes `{ position, lookAt, fov }`, ease with smoothstep, and damp the camera toward the target each frame.
- **Rendering budget:** one `WebGLRenderer`, one scene (toggle visibility of groups per section), shared geometries and materials, dispose of nothing on hot paths. Throttle expensive work (day/night uniform, moon phase, clocks) to once per second or less.
- **Countdown math:** compute remaining ms from `TARGET_UTC` each tick, derive days/hours/minutes/seconds, clamp at zero, and fire the "finale" state change exactly once.
- **Pointer/touch:** raycast for landmark hotspots; also give every hotspot an accessible HTML button fallback.
- **No dependencies beyond three.js.** Any addon (loaders, controls) must also be vendored. Prefer none.

---

## 7. Explicitly out of scope (do NOT build these)

- No daily-unlock content gating.
- No Easter eggs, hidden codes, or puzzle/cipher paths.
- No floating polaroid / photo gallery.
- No mini-games.
- No backend, guestbook, or form that writes data.
- No terminal commands beyond `git log` for now.

## 8. Design so these can be added later (don't build them yet)

- More **terminal commands** (the registry in §4.5 is the hook).
- **Milestone orbs** (100 / 50 / 30 / 7 / 1 days left).
- A **Boulder Flatirons** low-poly landmark to mirror her Italy.
- A **gelato counter** and other silly interactive bits.

Structure the code so each of these is an additive change, not a refactor.

---

## 9. Build order

Build in this order and make each step work before the next:
1. Static page scaffold, palette, typography, section layout, config/content files.
2. Countdown (DOM) + starfield + scroll system.
3. Globe: dotted land, atmosphere, pins, arc, then day/night shading.
4. Plane on the arc with progress readout and status lines.
5. Her Italy with the three landmarks and note cards.
6. Clocks + moon.
7. Terminal with `git log`.
8. Finale (pre and post target states).
9. Polish: copy pass in the funny → romantic → nerdy priority, mobile performance pass, reduced-motion pass, WebGL fallback.
10. README.

## 10. Acceptance criteria

- Opens and runs from a plain static file server with **zero console errors and zero external network requests**.
- Deploys to GitHub Pages under a repo subpath without any path fixes.
- Countdown is correct to the second against `2027-04-09T09:00:00Z`, unaffected by the viewer's time zone or DST.
- With `?now=` overrides, I can verify: plane at 0%, ~50%, 100%; the "final hour" state; the finale firing live across the zero crossing; and the finale on load after the date.
- The plane's position and the "km to go" readout agree with each other and with `progress`.
- Smooth scrolling on a mid-range phone; no layout breakage from 320px to ultrawide.
- Works with `prefers-reduced-motion`, and degrades gracefully without WebGL.
- `git log` renders correctly, the input accepts typing, and unknown commands return the funny error.
- Every `TODO` placeholder is easy to find (`grep -R "TODO"`) and the site still looks complete with the placeholders in place.

## 11. Deliverables

1. The complete repo, ready to push to GitHub Pages.
2. A `README.md` covering: how to run locally (e.g. `python3 -m http.server`), how to deploy to GitHub Pages, the `?now=` test override, the three.js version vendored, and a checklist of every `TODO` I need to fill in (names, plane start date and direction, commits, landmark notes, finale message).
3. A short summary of any decisions you made where this spec was ambiguous.

TODO:
fill out todos
add a new beggining scene that says hi lizzie
since you are bad at knowing where the countdown on snap is
remove terminal and comp sci references


change % of the way there
<div class="readout panel reveal is-shown" data-reveal="0.3,0.96">
          <p id="flight-pct" class="readout__pct">0.9% of the way there</p>
          <p id="flight-togo" class="readout__togo mono">≈ 8,870 km (5,511 mi) to go</p>
          <div class="track" aria-hidden="true">
            <span id="flight-from" class="track__end">Rome</span>
            <div class="track__line"><div id="flight-fill" class="track__fill" style="width: 1%;"></div><svg id="flight-icon" class="track__plane" viewBox="0 0 24 24" style="left: 1%;"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" transform="rotate(90 12 12)"></path></svg></div>
            <span id="flight-to" class="track__end">Boulder</span>
          </div>
          <p id="flight-status" class="readout__status">Status: in transit (emotionally).</p>
          <p id="flight-foot" class="readout__foot">Great-circle distance via haversine: 8,959 km. Progress = time elapsed ÷ total wait. Plane not to scale; may be emotionally larger than it appears.</p>
        </div>


in the end, show time since and percentage of the way there

