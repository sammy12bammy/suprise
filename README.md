# Until April 9

A scroll-driven 3D countdown from Boulder to Rome/Florence: a "Hi Lizzie!" under the stars, a purple starfield countdown, a dotted globe with a flight arc and a little plane, a low-poly Italy with three landmarks, the real moon phase, and a finale that unlocks at **2027-04-09 09:00 UTC** (11:00 in Rome, 3:00 AM in Boulder).

It's 100% static: plain HTML/CSS/ES modules and a vendored three.js. There's no build step, no server code, no analytics, and no network requests to anything except its own files.

---

## Run it locally

ES modules, import maps and reading the mask PNGs all need a real HTTP origin. Double-clicking `index.html` (`file://`) won't run the JavaScript, and the page will say so. Serve the folder instead:

```sh
cd path/to/this/repo
python3 tools/serve.py        # → http://localhost:8000/  (or: python3 tools/serve.py 8001)
```

`tools/serve.py` is `python3 -m http.server` with caching turned off. With the plain server, browsers can keep using an old copy of a JS file after you edit it (for example, new text not showing up). If that happens, hard-reload with Cmd+Shift+R.

## Deploy to GitHub Pages

1. Push this folder to a GitHub repo (e.g. `until-april`).
2. Go to **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, then pick `main` and `/ (root)`.
3. After a minute it's live at `https://<you>.github.io/until-april/`.

All paths are relative, so it works under a project subpath without changes. `.nojekyll` is included so Pages serves everything as-is. Any other static host (Netlify, Cloudflare Pages, Vercel static) works the same way.

## Testing with a fake "now" (dev only)

Add `?now=<ISO UTC instant>` to the URL. The site acts as if it's that moment, and time keeps ticking forward from there. Nothing on the page mentions this.

| What to check | URL suffix |
|---|---|
| Plane at the gate (0%) | `?now=2026-12-11T12:00:00Z` |
| Plane at 50% (over Greenland) | `?now=2027-02-09T04:30:00Z` |
| Final day | `?now=2027-04-08T12:00:00Z` |
| Final hour (glow + heartbeat) | `?now=2027-04-09T08:30:00Z` |
| **Live zero crossing** (fireworks fire on screen) | `?now=2027-04-09T08:59:50Z` |
| After the date (finale on load, plane landed) | `?now=2027-04-10T12:00:00Z` |

The plane flies **Florence → Boulder** and took off **Dec 12, 2026**. Its position along the arc is `progress = (now − PLANE_START) / (TARGET − PLANE_START)`, clamped to 0–1: the share of the Dec 12 → Apr 9 wait that has passed. That's the same number the % tracker in the last section shows, and the same fraction of the 8,739 km great-circle distance (haversine). The tracker is filled in by `js/ui/flight.js`.

Other things worth checking:
- **Reduced motion**: turn on your OS's "Reduce motion" setting. The camera then cuts to one still view per section with no flights, spin, twinkle, fireworks, or auto-typing.
- **No WebGL**: launch Chrome with `--disable-3d-apis` (or set `webgl.disabled` to true in Firefox's `about:config`). The page falls back to a styled text version where the countdown, clocks, an SVG moon phase, landmark notes, and the finale (with CSS confetti) all still work.

## Return visits

Once she has scrolled to the finale, her browser remembers it (one `localStorage` flag, on that device only, and nothing is sent anywhere). After that, opening the link again lands straight on the finale card, with a "↑ Start from the beginning" button under it. Reloading or pressing Back doesn't trigger the jump. A different device, a private window, or cleared site data starts from the top.

- Change the behaviour with `RETURN_TO_FINALE` in `js/config.js`: `'always'` (the default), `'after'` (only once the countdown has hit zero), or `'never'`.
- Your own browser remembers your visits too. Add `?fresh` to the URL (e.g. `…/suprise/?fresh`) to reset it. Send her the plain link.

## Things to fill in (`grep -R "TODO" js`)

- [ ] **Names** in `js/config.js`: `HIS_NAME`, `HER_NAME`. While they still start with `TODO`, the site shows "boyfriend" / "you" so nothing looks broken.
- [x] **Plane start / route** in `js/config.js`: `PLANE_START_UTC` is 2026-12-12, `PLANE_DIRECTION` is `'florence->boulder'`, and `ARC_DESTINATION` is `'florence'`.
- [ ] **Landmark notes** in `js/content.js` → `LANDMARKS` (Colosseum, Duomo, Ponte Vecchio): a memory, a plan, or something sweet.
- [ ] **Finale message** in `js/content.js` → `FINALE.after` (title + paragraphs).
- [ ] Skim every line marked `// SAMPLE` (jokes, status lines, captions) and keep, tweak, or replace.

All user-facing text lives in `js/content.js` (and the facts in `js/config.js`). `{curly}` words such as `{days}`, `{km}`, `{romeTime}` and `{her}` are filled in live; the list is at the top of `content.js`.

> The finale is gated on the client only, so the message is readable in the page source. That's fine for this, but don't put anything there you wouldn't want found early.

## How it's put together

```
index.html            one fixed <canvas> + seven scrolling <section>s (intro first, flight tracker last)
css/styles.css        palette tokens, layout, reduced-motion + no-WebGL styles
js/main.js            bootstrap: copy, text UI, the 1-second ticker, then loads the 3D
js/world.js           renderer, scene, render loop, resize, tab-hidden pause, picking
js/journey.js         the camera script: keyframes anchored to [section, progress]
js/scroll.js          section progress, reveals, keyframe interpolation + veil
js/config.js          facts (dates, places, names)
js/content.js         every user-facing string
js/scenes/            starfield, globe, plane, italy (terrain + landmarks), moon, finale (fireworks)
js/ui/                countdown, flight tracker (last section), clocks, terminal (section currently removed), landmark notes, finale
js/lib/               geo (haversine, slerp arcs), astro (sun position, moon phase), time, format, events
vendor/               three.js r187 (three.module.js + three.core.js) + its MIT license
assets/               land-mask.png (global), italy-mask.png (region), from Natural Earth
tools/make_masks.py   regenerates the masks (not needed to run the site)
tools/serve.py        local dev server with caching off
```

- **three.js**: version **0.187.0 (r187)**, vendored unmodified from the npm package. r187 splits the module build into `three.module.js` and `three.core.js`, which is why both files are there. The import map in `index.html` points `three` at `./vendor/three.module.js`.
- **Map data**: [Natural Earth](https://www.naturalearthdata.com/) 1:50m land and admin-0 countries, which are public domain. `land-mask.png` is a 512×256 equirectangular land mask. `italy-mask.png` is a 208×184 crop (lng 6–19°, lat 36–47.5°) where R = land and G = Italy. To regenerate: `python3 tools/make_masks.py ne_50m_land.geojson ne_50m_admin_0_countries.geojson assets/`.
- **Time**: everything derives from `TARGET_UTC` and `Date.now()` (or `?now=`). Time zones go through `Intl.DateTimeFormat` with IANA zones, so DST is handled for both cities (the gap is 8 hours most of the year, and 7 for the few weeks in March and Oct/Nov when the US and EU switch on different dates).
- **Moon**: the phase is the age into the mean synodic month (29.530588853 days) since the new moon of 2000-01-06 18:14 UTC. The 3D moon is lit from the matching sun angle, with the waxing side on the right.
- **Day/night on the globe**: a low-precision solar position (well under 1° of error) gives the subsolar point, updated every 10 s.
- **Performance**: there's one renderer and one scene, and each "world" is a group that gets shown or hidden. There's no post-processing: glows are additive sprites and fresnel shaders. The device pixel ratio is capped at 2 and drops automatically if frames get slow. The loop pauses when the tab is hidden.

## Adding things later (each is an additive change)

- **The `git log` terminal** (removed for now): `js/ui/terminal.js` and the `TERMINAL` / `COMMITS` copy in `content.js` are still there. To bring it back, restore its `<section>` in `index.html`, the `initTerminal` call in `main.js`, and its styles.
- **Milestone orbs (100/50/30/7/1 days)**: subscribe to the `'tick'` event (`js/lib/events.js`), which gives you `{ now, remaining, progress }` every second, and add a scene module.
- **Boulder Flatirons landmark**: add a scene in `js/scenes/`, register it as a new world in `world.js` (`worlds = { … }`), and give it keyframes in `journey.js`. The veil handles the cut between worlds.
- **Gelato counter and other silly bits**: same as milestone orbs. Copy goes in `content.js`, and the bits listen on the event bus.
