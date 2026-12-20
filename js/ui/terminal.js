// A small faux terminal. Real <input>, real output, one real command.
//
// To add a command later, add ONE entry to `commands` below:
//   'whoami': (term) => term.print([[{ text: 'boyfriend' }]]),
// A command receives the terminal API and the raw args string, and may return a Promise.

import { CONFIG, NAMES } from '../config.js';
import { COMMITS, DONE_COMMIT, PENDING_COMMIT, TERMINAL } from '../content.js';
import { now, TARGET_MS } from '../lib/time.js';
import { fmt, globalVars, tzOffsetMinutes } from '../lib/format.js';
import { on } from '../lib/events.js';

// ── Command registry ────────────────────────────────────────────────────────
export const commands = {
  'git log': (term) => term.print(gitLogLines(), { paged: true }),
};

// ── git log ────────────────────────────────────────────────────────────────
/** Deterministic, real-looking 40-char hex "SHA" from a string (FNV-1a + avalanche, 5 rounds). */
export function fakeSha(str) {
  let out = '';
  for (let seed = 1; out.length < 40; seed++) {
    let h = (0x811c9dc5 ^ Math.imul(seed, 0x9e3779b1)) >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    out += (h >>> 0).toString(16).padStart(8, '0');
  }
  return out.slice(0, 40);
}

const slug = (s) => s.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9._-]/g, '') || 'me';

function gitDateOnly(iso) {
  const ms = Date.parse(`${iso.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(ms)) return iso;
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.month} ${p.day} ${p.year}`;
}

function gitDateFull(ms, tz) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
  const off = tzOffsetMinutes(tz, ms);
  const sign = off < 0 ? '-' : '+';
  const a = Math.abs(off);
  const z = `${sign}${String(Math.floor(a / 60)).padStart(2, '0')}${String(a % 60).padStart(2, '0')}`;
  return `${p.weekday} ${p.month} ${p.day} ${p.hour}:${p.minute}:${p.second} ${p.year} ${z}`;
}

function author(who) {
  return who === 'her' ? `${NAMES.her} <${TERMINAL.herEmail}>` : `${NAMES.his} <${TERMINAL.authorEmail}>`;
}

export function gitLogLines(t = now()) {
  const vars = { ...globalVars(t), herEmail: TERMINAL.herEmail };
  const history = [...COMMITS].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const done = t >= TARGET_MS;
  const head = done ? DONE_COMMIT : PENDING_COMMIT;
  const lines = [];

  const pushCommit = ({ sha, decorate, merge, who, date, message }) => {
    const header = [{ text: 'commit ', cls: 't-hash' }, { text: sha.slice(0, 7), cls: 't-hash' }];
    if (decorate) {
      header.push({ text: ' (', cls: 't-hash' });
      decorate.split(/,\s*/).forEach((d, i) => {
        if (i) header.push({ text: ', ', cls: 't-hash' });
        if (d.startsWith('HEAD')) {
          const [h, ...rest] = d.split(' -> ');
          header.push({ text: h, cls: 't-head' });
          if (rest.length) header.push({ text: ' -> ', cls: 't-hash' }, { text: rest.join(' -> '), cls: 't-ref' });
        } else if (d.startsWith('tag:')) {
          header.push({ text: d, cls: 't-tag' });
        } else header.push({ text: d, cls: 't-ref' });
      });
      header.push({ text: ')', cls: 't-hash' });
    }
    lines.push(header);
    if (merge) lines.push([{ text: `Merge: ${merge}` }]);
    lines.push([{ text: `Author: ${author(who)}` }]);
    lines.push([{ text: `Date:   ${date}` }]);
    lines.push([]);
    for (const l of fmt(message, vars).split('\n')) lines.push([{ text: l ? `    ${l}` : '' }]);
    lines.push([]);
  };

  const tip = history[0];
  pushCommit({
    sha: fakeSha(`${head.message}|${CONFIG.TARGET_UTC}`),
    decorate: head.decorate,
    merge: done && tip ? `${fakeSha(`${tip.date}|${tip.message}`).slice(0, 7)} ${fakeSha('italy').slice(0, 7)}` : null,
    who: 'him',
    date: gitDateFull(TARGET_MS, CONFIG.PLACES.rome.tz),
    message: head.message,
  });
  for (const c of history) {
    pushCommit({
      sha: fakeSha(`${c.date}|${c.message}`),
      who: c.author,
      date: gitDateOnly(String(c.date)),
      message: c.message,
    });
  }
  if (lines.length && lines[lines.length - 1].length === 0) lines.pop();
  return lines;
}

// ── Terminal UI ────────────────────────────────────────────────────────────
export function initTerminal({ reduced }) {
  const out = document.getElementById('term-out');
  const form = document.getElementById('term-form');
  const input = document.getElementById('term-input');
  const promptEl = document.getElementById('term-prompt');
  const chip = document.getElementById('term-chip');
  const root = document.getElementById('terminal');
  if (!out || !form || !input) return;

  const prompt = `${slug(NAMES.his)}@${TERMINAL.host}:${TERMINAL.cwd} (${TERMINAL.branch})$`;
  promptEl.textContent = prompt;
  input.placeholder = TERMINAL.placeholder || '';
  const history = [];
  let histIndex = -1;
  let queue = Promise.resolve();
  let busy = false;
  let autoRan = false;
  let missCount = 0;
  const isReduced = () => reduced();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function lineEl(segments) {
    const el = document.createElement('span');
    el.className = 't-line';
    for (const s of segments) {
      const span = document.createElement('span');
      if (s.cls) span.className = s.cls;
      span.textContent = s.text;
      el.appendChild(span);
    }
    return el;
  }

  const term = {
    /** Print lines (arrays of {text, cls} segments). Animated unless reduced motion. */
    async print(lines, { paged = false } = {}) {
      const first = out.lastElementChild;
      const instant = isReduced() || document.hidden;
      for (let i = 0; i < lines.length; i++) {
        out.appendChild(lineEl(lines[i]));
        if (!instant) {
          if (!paged) out.scrollTop = out.scrollHeight;
          await sleep(i < 2 ? 60 : 22);
        }
      }
      // Like a pager: keep the start of long output in view.
      if (paged && first) out.scrollTop = Math.max(0, first.offsetTop - 8);
      else out.scrollTop = out.scrollHeight;
    },
    clear() {
      out.textContent = '';
    },
  };

  function echo(cmd) {
    out.appendChild(lineEl([{ text: `${prompt} `, cls: 't-prompt' }, { text: cmd, cls: 't-cmd' }]));
    out.scrollTop = out.scrollHeight;
  }

  function notFound(cmd) {
    const suffixes = TERMINAL.notFoundSuffix;
    const suffix = suffixes[missCount++ % suffixes.length];
    const [first, sub] = cmd.split(' ');
    const shown = (s) => (s.length > 40 ? `${s.slice(0, 40)}…` : s);
    const msg =
      first === 'git' && sub
        ? `git: '${shown(sub)}' is not a git command. See 'git --help'.`
        : `bash: ${shown(first)}: command not found`;
    return term.print([[{ text: msg, cls: 't-err' }], [{ text: suffix, cls: 't-dim' }]]);
  }

  function run(raw) {
    const cmd = raw.trim().replace(/\s+/g, ' ');
    queue = queue.then(async () => {
      busy = true;
      echo(cmd);
      if (cmd) {
        history.unshift(cmd);
        const key = Object.keys(commands).find((k) => k === cmd) ?? Object.keys(commands).find((k) => k === cmd.toLowerCase());
        if (key) await commands[key](term, cmd.slice(key.length).trim());
        else await notFound(cmd);
      }
      busy = false;
    });
    return queue;
  }

  async function typeAndRun(cmd) {
    if (busy) return;
    busy = true;
    if (!isReduced()) {
      input.value = '';
      for (const ch of cmd) {
        input.value += ch;
        await sleep(70 + Math.random() * 50);
      }
      await sleep(260);
    }
    input.value = '';
    busy = false;
    await run(cmd);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (busy) return;
    const v = input.value;
    input.value = '';
    histIndex = -1;
    run(v);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' && history.length) {
      e.preventDefault();
      histIndex = Math.min(history.length - 1, histIndex + 1);
      input.value = history[histIndex];
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      histIndex = Math.max(-1, histIndex - 1);
      input.value = histIndex >= 0 ? history[histIndex] : '';
    }
  });

  // Tapping anywhere in the window focuses the input (like a real terminal).
  out.addEventListener('click', () => {
    if (!window.getSelection()?.toString()) input.focus({ preventScroll: true });
  });

  chip?.addEventListener('click', () => typeAndRun('git log'));

  // Auto-type `git log` the first time the terminal scrolls into view.
  const auto = () => {
    if (autoRan) return;
    autoRan = true;
    if (!input.value && !history.length) typeAndRun('git log');
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting && e.intersectionRatio > 0.35) && root.classList.contains('is-shown')) {
          io.disconnect();
          setTimeout(auto, 350);
        }
      },
      { threshold: [0.35, 0.6] },
    );
    io.observe(root);
    // .is-shown is toggled by scroll; re-check when it changes.
    new MutationObserver(() => {
      if (root.classList.contains('is-shown') && !autoRan) {
        const r = root.getBoundingClientRect();
        if (r.top < innerHeight * 0.75 && r.bottom > 0) {
          io.disconnect();
          setTimeout(auto, 350);
        }
      }
    }).observe(root, { attributes: true, attributeFilter: ['class'] });
  } else auto();

  // The pending commit becomes a merge when the countdown hits zero.
  on('zero', ({ live }) => {
    if (live && autoRan) {
      term.print([[], [{ text: `[${TERMINAL.branch} ${fakeSha('merged').slice(0, 7)}] reunion: merged. (run git log)`, cls: 't-head' }]]);
    }
  });

  return { run, term };
}
