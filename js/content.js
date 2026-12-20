// ─────────────────────────────────────────────────────────────────────────────
//  All user-facing copy lives here.
//
//  • Lines marked  // SAMPLE  are placeholder jokes/lines. Keep, tweak, or replace.
//  • Lines marked  // TODO:   need real content from you (run: grep -R "TODO" .).
//  • {curly} words are filled in live by the site, e.g. {days}, {km}, {romeTime}.
//    Available everywhere: {his} {her} {days} {kmRough} {totalKm} {date}
//    {romeTime} {boulderTime} {diff}. Section-specific ones are noted inline.
//
//  Tone, in priority order: funny → romantic → nerdy.
// ─────────────────────────────────────────────────────────────────────────────

export const META = {
  title: 'Until April 9',
  description: 'A highly scientific countdown.',
};

// ── 1. Hero / countdown ─────────────────────────────────────────────────────
export const HERO = {
  eyebrow: 'A highly scientific countdown, commissioned by one (1) boyfriend.', // SAMPLE
  title: 'Estimated time until I can steal your fries in person.', // SAMPLE
  units: { days: 'days', hours: 'hours', minutes: 'min', seconds: 'sec' },
  when: '{date} · {romeTime} in Rome · {boulderTime} in Boulder',
  // Swapped in as the deadline approaches:
  finalDay: 'Final day. Please remain calm. I am not remaining calm.', // SAMPLE
  finalHour: 'Final hour. Pretend you are not refreshing this page.', // SAMPLE
  arrived: "It's today. Buffering complete.", // SAMPLE
  scrollHint: "Keep scrolling. It won't make the time go faster, but I tried.", // SAMPLE
  scrollHintArrived: 'Something just unlocked at the bottom of this page ↓', // SAMPLE
};

// ── 2. Globe + plane ────────────────────────────────────────────────────────
export const FLIGHT = {
  // {pct} {km} {mi}
  pct: '{pct}% of the way there',
  toGo: '≈ {km} km ({mi} mi) to go',
  toGoClose: '≈ {m} m ({ft} ft) to go. I can practically see you.', // SAMPLE (last kilometre)
  // Status lines by progress. `upTo` is the progress fraction (0..1) where each stops applying.
  status: [
    { upTo: 0, text: 'Status: at the gate. Pretending to read a book.' }, // SAMPLE (before PLANE_START)
    { upTo: 0.25, text: 'Status: in transit (emotionally).' }, // SAMPLE
    { upTo: 0.5, text: 'Status: cruising altitude. Seatbelt sign off, feelings on.' }, // SAMPLE
    { upTo: 0.75, text: "Status: past halfway. It's all downhill from here (the good kind)." }, // SAMPLE
    { upTo: 0.97, text: 'Status: almost there. Tray tables up. Heart rate up.' }, // SAMPLE
    { upTo: 0.99999, text: 'Status: final approach. Please return your seat to the upright, overjoyed position.' }, // SAMPLE
  ],
  landedPct: 'Landed.',
  landedToGo: '0 km to go. Zero. None. Nada.', // SAMPLE
  landedStatus: 'Status: please remain seated until the aircraft has come to a complete stop. (I will not be doing that.)', // SAMPLE
  // {totalKm}
  footnote: 'Great-circle distance via haversine: {totalKm} km. Progress = time elapsed ÷ total wait. Plane not to scale; may be emotionally larger than it appears.', // SAMPLE
};

// ── 3. Her Italy ────────────────────────────────────────────────────────────
// The first quiet section. Short and sincere.
export const ITALY = {
  eyebrow: 'Your Italy',
  title: 'Somewhere down there is you.', // SAMPLE
  body: "You get the Colosseum. I get a countdown. I still think I'm the lucky one.", // SAMPLE
  hint: 'Tap a landmark',
};

// One note per landmark. `id` must stay the same (it links to the 3D model).
export const LANDMARKS = [
  {
    id: 'colosseum',
    name: 'Colosseum',
    place: 'Rome',
    // TODO: replace with a real memory, a plan for when I visit, or something sweet.
    note: 'They built this in about eight years with no Stack Overflow. We just have to survive {days} more days. We can do that.', // SAMPLE
  },
  {
    id: 'duomo',
    name: 'Il Duomo',
    place: 'Florence',
    // TODO: replace with a real memory, a plan for when I visit, or something sweet.
    note: 'Brunelleschi built a dome everyone said couldn’t stand up, without scaffolding underneath it. I’m building a countdown website. We all cope differently.', // SAMPLE
  },
  {
    id: 'pontevecchio',
    name: 'Ponte Vecchio',
    place: 'Florence',
    // TODO: replace with a real memory, a plan for when I visit, or something sweet.
    note: 'A bridge that has held on since 1345, through floods and wars and a few billion tourists. Some connections are just built to last.', // SAMPLE
  },
];

// ── 4. Same moon, two clocks ────────────────────────────────────────────────
export const MOON = {
  eyebrow: 'Same moon, two clocks',
  title: "We're under the same moon.", // SAMPLE
  meLabel: 'Me',
  youLabel: 'You',
  awake: 'probably awake',
  asleep: 'probably asleep',
  sunUp: 'sun up',
  sunDown: 'sun down',
  // {diff}
  diff: "Rome is {diff} hours ahead. You're living in my future. Any spoilers?", // SAMPLE
  // {romeTime} {boulderTime}
  reunion: '{romeTime} in Rome. {boulderTime} in Boulder.',
  // {phase} {lit} {age}
  caption: '{phase} · {lit}% lit',
  nerd: 'Day {age} of a 29.53-day synodic month. Same number on both sides of the Atlantic.', // SAMPLE
};

// ── 5. Terminal ─────────────────────────────────────────────────────────────
export const TERMINAL = {
  eyebrow: 'Version history',
  title: 'Our story, version-controlled.', // SAMPLE
  windowTitle: '~/us — bash',
  host: 'boulder',
  cwd: '~/us',
  branch: 'main',
  authorEmail: 'sam@boulder', // TODO: optional, shown in commit authors
  herEmail: 'lizzie@firenze', // TODO: optional, for commits authored by her
  chip: 'run git log',
  inputLabel: 'Type a command',
  placeholder: 'type a command…',
  // Rotated after "command not found".
  notFoundSuffix: [
    '(more commands arriving… eventually, like our flights)', // SAMPLE
    '(feature request logged. ETA: after April 9)', // SAMPLE
    '(try git log. it’s the only thing that works right now, much like me before coffee)', // SAMPLE
  ],
};

// Commit history. Newest first is how it prints; order here doesn't matter.
// date: 'YYYY-MM-DD'. author: 'him' (default) or 'her'.
// TODO: replace all of these SAMPLE commits with your real history (dates too).
export const COMMITS = [
  { date: '2025-09-12', message: 'Initial commit: said hi. Played it cool.\n\n(Did not play it cool.)' }, // SAMPLE
  { date: '2025-11-03', message: 'fix: stop refreshing messages every 4 seconds\n\nStatus: wontfix' }, // SAMPLE
  { date: '2026-02-14', message: 'feat: add you to every plan I make' }, // SAMPLE
  { date: '2026-08-30', message: 'refactor: sleep schedule around Central European Time' }, // SAMPLE
  { date: '2026-10-21', message: 'docs: keep a list of every little thing I want to tell you in person' }, // SAMPLE
  { date: '2026-12-20', message: 'chore: count the days\n\nStarted on paper. Escalated to WebGL.' }, // SAMPLE
];

// The top commit changes once the countdown hits zero.
export const PENDING_COMMIT = { message: 'WIP: reunion (April 9)', decorate: 'HEAD -> main' };
export const DONE_COMMIT = {
  message: "Merge branch 'italy' into 'boulder'\n\nreunion: finally merged. No conflicts.\n\nCo-authored-by: {her} <{herEmail}>", // SAMPLE
  decorate: 'HEAD -> main, tag: reunion-v1.0',
};

// ── 6. Finale ───────────────────────────────────────────────────────────────
export const FINALE = {
  before: {
    eyebrow: '$ git checkout reunion',
    error: "error: pathspec 'reunion' did not match any file(s) known to git (yet)",
    title: 'Nothing to see here yet.', // SAMPLE
    body: "Go away. (Come back later. Don't go away.)", // SAMPLE
    // {date} {romeTime} {days}
    meta: 'Unlocks {date} at {romeTime} Rome time. I checked the code. Twice.', // SAMPLE
  },
  after: {
    eyebrow: "Switched to branch 'reunion'",
    // TODO: your real finale message. One string per paragraph.
    title: 'Hi. You made it to the end.', // SAMPLE
    message: [
      'If you are reading this, the countdown hit zero, which means I am either standing next to you or sprinting through an airport. Either way: hi.', // SAMPLE
      'I missed you for every single one of those {totalDays} days. Not in a sad way. In a "saving everything up" way.', // SAMPLE
      'Now please put your phone down. I am right here.', // SAMPLE
    ],
    signoff: '— {his}',
  },
};

// (The no-JavaScript message lives in index.html, since content.js can't run without JS.)
