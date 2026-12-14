/* Design Agent's key visual (hero.html, hero.css), on white: one moment, shown large — the moment the case study's live
   demo plays (demo.js, replies.js). Written as the ui-motion-video skill writes a scene: every frame is a pure function
   of time, seek(t); springs are closed-form step responses, a value with several targets is the sum of one step per
   change, and every spring rests (REST) before the loop comes round, so the last frame is the first. Layout is measured
   once, after the fonts. The story, on a 9-second loop:

   0.25 the designer's cursor comes in; a double-click selects 「マスターカード」 in the Japanese copy's security note
   1.6  MasterCard is typed over it; the edit is marked
   2.85 the plugin turns the edit into a lesson; the designer confirms it
   4.6  the next run: the plan ticks off, and its report keeps MasterCard and cites the lesson
   8.25 everything returns, and it starts again

   ?layout=hero (default): the case study's hero, placed right of the title, in the page's language; under 1200px wide,
   a compact layout (the phone and the lesson, no plugin) under the title. The visitor can take the designer's place
   ("Your turn", at the end).
   ?layout=cover: the 532 × 322 card cover at 2× (1064 × 644), in English: the payoff held, which
   design-system/tools/capture-design-agent-cover.mjs films (window.seek) for the card's loop. ?lang=en|zh overrides the
   language.
   Reduced motion: the payoff, held. Reviewing: ?pause&t=<seconds> holds a frame; window.seek(t). */

const D = 9;
const REST = 3e-4;
const PAYOFF = 7.4;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Springs ---------- */
function under(t, w, z) {
  if (t <= 0) return 0;
  const wd = w * Math.sqrt(1 - z * z);
  const e = Math.exp(-z * w * t);
  return e < REST ? 1 : 1 - e * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t));
}
function crit(t, w) {
  if (t <= 0) return 0;
  const r = Math.exp(-w * t) * (1 + w * t);
  return r < REST ? 1 : 1 - r;
}
const SP = { w: 15, z: 0.86 };   // position, size
const POP = { w: 20, z: 0.6 };   // a small thing arriving
const MOVE = { w: 8, z: 0.94 };  // the cursor's travel
const FADE = { w: 14, z: 1 };    // opacity: never past 1
const QUICK = { w: 32, z: 1 };   // a fade that must finish fast
const step = (t, s) => (s.z >= 1 ? crit(t, s.w) : under(t, s.w, s.z));
/** A track: keys [[t0, v0], [t1, v1], …]; the sum of one step per change. */
const tr = (t, keys, s = SP) => keys.reduce((v, [ti, vi], i) => (i ? v + (vi - keys[i - 1][1]) * step(t - ti, s) : vi), 0);
/** Presence between an entrance and an exit, 0…1. */
const on = (t, tin, tout = Infinity, s = FADE) => step(t - tin, s) - (Number.isFinite(tout) ? step(t - tout, s) : 0);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const q = v => Math.round(v * 8) / 8;

/* ---------- The beats ---------- */
const T = {
  enter: 0.25, dbl: [1.15, 1.3], type: 1.6, mark: 2.35, lesson: 2.85, toOk: 3.25, confirm: 3.95, leave: 4.3,
  run: 4.6, ticks: [4.95, 5.25, 5.55], report: 5.85, chip: 6.05, link: 6.15, reset: 8.25, swap: 8.55,
};
const CH = 0.055;              // one typed letter
const NEW = 'MasterCard';
const OLD = 'マスターカード';
const CLICKS = [...T.dbl, T.confirm];

/* ---------- Copy ---------- */
const params = new URLSearchParams(location.search);
const layoutName = params.get('layout') === 'cover' ? 'cover' : 'hero';
const parentRoot = (() => { try { return window.parent !== window ? window.parent.document.documentElement : null; } catch { return null; } })();
const pageLang = () => {
  const asked = params.get('lang') ?? parentRoot?.dataset.locale ?? (layoutName === 'cover' ? 'en' : navigator.language.startsWith('zh') ? 'zh' : 'en');
  return asked === 'zh' ? 'zh' : 'en';
};
let lang = pageLang();

const COPY = {
  zh: {
    slogan: ['Edited once.', 'Learned for good.'],
    tabs: ['对话', '经验库'], scope: '1 个画框 · Add credit card', goal: '把这个页面做成日语版本，检查排版',
    planK: '计划', plan: ['日语版本', '检查并修正排版', '交付报告'],
    raK: '交付报告', ra1: '1 个日语副本，原页面未改动', ra2: '检查通过，没有溢出',
    rbK: '交付报告 · 下一次任务', rb1: '1 个日语副本，原页面未改动', rb2: '品牌名保留 MasterCard，代码检查通过', chip: '用到 1 条经验',
    lessonK: '从你的修改中学到', confirm: '确认', ok: '✓ 已确认', rule: '日语里的品牌名保留官方写法：写 MasterCard，不音译', src: '安全说明 · ja',
    you: '你改的', cursor: '你', hint: '点这里，换你来改',
  },
  en: {
    slogan: ['Edited once.', 'Learned for good.'],
    tabs: ['Chat', 'Experience'], scope: '1 frame · Add credit card', goal: 'Make a Japanese version; check the layout',
    planK: 'Plan', plan: ['Japanese version', 'Check and fix the layout', 'Report'],
    raK: 'Report', ra1: '1 Japanese copy; the original untouched', ra2: 'Checks passed; no overflow',
    rbK: 'Report · the next run', rb1: '1 Japanese copy; the original untouched', rb2: 'Kept MasterCard; the code check passed', chip: 'Used 1 lesson',
    lessonK: 'Learned from your edit', confirm: 'Confirm', ok: '✓ Confirmed', rule: 'In Japanese, keep brand names as spelled: MasterCard', src: 'Security note · ja',
    you: 'Your edit', cursor: 'You', hint: 'Click to make the edit yourself',
  },
};

/* ---------- Layouts, in stage units ----------
   The phone holds the 375 × 812 export at scale s. The hero's stage sits in REGION: right of the title column (at most
   42 % of the hero), under the nav; the cover's is the whole image. */
const BEZEL = 11;
const LAYOUTS = {
  hero: {
    W: 780, H: 800,
    phone: { x: 24, y: 40, s: 0.8 },
    panel: { x: 420, y: 92, w: 340 },
    lesson: { x: 176, y: 560, w: 350 },
  },
  // Under 1200px, below the title: no plugin, the phone cut at the top as the cover's.
  compact: {
    W: 560, H: 480,
    phone: { x: 200, y: -283, s: 0.9 },
    lesson: { x: 16, y: 262, w: 380 },
    clip: true,
  },
  cover: {
    W: 1064, H: 644,
    name: { x: 64 },
    phone: { x: 626, y: -222, s: 1 },
    lesson: { x: 540, y: 404, w: 400 },
  },
};
const pick = () => (layoutName === 'cover' ? 'cover' : innerWidth < 1200 ? 'compact' : 'hero');
let L = LAYOUTS[pick()];
const REGION = () => ({
  cover: { x: 0, y: 0, w: innerWidth, h: innerHeight },
  compact: { x: 16, y: innerHeight * 0.5, w: innerWidth - 32, h: innerHeight * 0.5 - 16 },
  hero: { x: innerWidth * 0.45, y: 76, w: innerWidth * 0.55 - Math.max(24, innerWidth * 0.025), h: innerHeight - 76 - 28 },
})[pick()];

const $ = sel => document.querySelector(sel);
const put = (el, x, y, w) => { el.style.left = `${x}px`; el.style.top = `${y}px`; if (w !== undefined) el.style.width = `${w}px`; };
let K = 1;   // the stage's scale
const M = {}; // measured once per layout

/** An element's box in stage units, whatever transforms lie between. */
function rel(el) {
  const s = $('#stage').getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { x: (r.left - s.left) / K, y: (r.top - s.top) / K, w: r.width / K, h: r.height / K };
}

function text() {
  const c = COPY[lang];
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  const set = (sel, value) => { $(sel).textContent = value; };
  set('#slogan-1', c.slogan[0]); set('#slogan-2', c.slogan[1]);
  set('#t-chat', c.tabs[0]); set('#t-exp', c.tabs[1]);
  set('#scope', c.scope); set('#goal', c.goal); set('#plan-k', c.planK);
  $('#plan').replaceChildren(...c.plan.map(item => {
    const li = document.createElement('li');
    li.append(document.createElement('i'), document.createElement('u'), Object.assign(document.createElement('b'), { textContent: '✓' }), item);
    return li;
  }));
  set('#ra-k', c.raK); set('#ra-1', c.ra1); set('#ra-2', c.ra2);
  set('#rb-k', c.rbK); set('#rb-1', c.rb1); set('#rb-2', c.rb2); set('#chip', c.chip);
  set('#ls-k', c.lessonK); set('#ls-confirm', c.confirm); set('#ls-ok', c.ok); set('#ls-rule', c.rule); set('#ls-src', c.src);
  set('#edit-who', c.you); set('#cursor-tag', c.cursor); set('#hint', c.hint);
}

function layout() {
  L = LAYOUTS[pick()];
  document.body.classList.toggle('lay-cover', layoutName === 'cover');
  const stage = $('#stage');
  stage.style.width = `${L.W}px`;
  stage.style.height = `${L.H}px`;
  // The compact layout's phone is cut at the top, clear of the title above: clipped there only (the shadows keep their
  // spread on the other sides), and faded in by white.
  stage.style.clipPath = L.clip ? 'inset(0 -400px -400px -400px)' : '';
  $('#fade').hidden = !L.clip;

  const { x, y, s } = L.phone;
  put($('#phone'), x, y);
  const box = $('#screen-box');
  box.style.width = `${375 * s}px`;
  box.style.height = `${812 * s}px`;
  box.style.borderRadius = `${41 * s}px`;
  $('#phone').style.borderRadius = `${41 * s + BEZEL}px`;
  $('#scr').style.transform = `scale(${s})`;

  const panel = $('#panel');
  panel.hidden = !L.panel;
  $('#links').style.display = L.panel ? '' : 'none';
  if (L.panel) put(panel, L.panel.x, L.panel.y, L.panel.w);
  // Below the panel, whatever its copy's length: the link from the lesson to the report needs its run.
  const lessonY = L.panel ? Math.max(L.lesson.y, L.panel.y + panel.offsetHeight + 36) : L.lesson.y;
  put($('#lesson'), L.lesson.x, lessonY, L.lesson.w);

  if (L.name) {
    const name = $('#name');
    put(name, L.name.x, 0);
    name.style.top = `${Math.round((L.H - name.offsetHeight) / 2 - 24)}px`;
  }
  fit();
}

/** The stage, contained and centred in its region. */
function fit() {
  const r = REGION();
  K = Math.min(r.w / L.W, r.h / L.H);
  $('#stage').style.transform = `translate(${r.x + (r.w - L.W * K) / 2}px, ${r.y + (r.h - L.H * K) / 2}px) scale(${K})`;
}

/** Everything seek() needs from the layout: the word before and after, the button's two widths, the link's ends. */
function measure() {
  for (const el of document.querySelectorAll('#stage *')) { el.style.translate = ''; el.style.scale = ''; }
  const word = $('#word');
  $('#caret').style.display = 'none';
  word.textContent = NEW; M.wNew = rel(word);
  word.textContent = OLD; M.wOld = rel(word);
  M.shown = OLD;

  const act = $('#ls-act');
  const em = parseFloat(getComputedStyle(act).fontSize);
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:inherit';
  act.append(probe);
  probe.textContent = COPY[lang].confirm; M.confirm = probe.offsetWidth + 1.8 * em;
  probe.textContent = COPY[lang].ok; M.ok = probe.offsetWidth + 1.6 * em;
  probe.remove();
  act.style.width = `${M.confirm}px`;
  const a = rel(act);
  M.okAt = { x: a.x + a.w * 0.5, y: a.y + a.h * 0.55 };

  const edit = $('#edit');
  put(edit, M.wNew.x - 6, M.wNew.y - edit.offsetHeight - 9);
  const mk = $('#mk-you');
  put(mk, M.wNew.x - 3, M.wNew.y - 1, M.wNew.w + 6);
  mk.style.height = `${M.wNew.h + 2}px`;
  put($('#hint'), M.wOld.x - 6, M.wOld.y + M.wOld.h + 11);

  M.park = { x: M.wOld.x + 300, y: L.H + 40 };
  M.at = { x: M.wOld.x + M.wOld.w * 0.55, y: M.wOld.y + M.wOld.h * 0.62 };
  M.aside = { x: M.wNew.x + M.wNew.w + 30, y: M.wNew.y + M.wNew.h + 18 };

  if (!$('#panel').hidden) {
    const lesson = rel($('#lesson'));
    const chip = rel($('#chip'));
    const s = { x: lesson.x + lesson.w - 56, y: lesson.y - 1 };
    const e = { x: chip.x + chip.w / 2, y: chip.y + chip.h + 4 };
    const d = (e.y - s.y) / 2;
    const path = `M${s.x} ${s.y}C${s.x} ${s.y + d} ${e.x} ${e.y - d} ${e.x} ${e.y}`;
    $('#link').setAttribute('d', path);
    $('#link-mask').setAttribute('d', path);
    $('#link-dot').setAttribute('cx', e.x);
    $('#link-dot').setAttribute('cy', e.y);
    const svg = $('#links');
    svg.setAttribute('width', L.W);
    svg.setAttribute('height', L.H);
  }
}

/* ---------- One frame ---------- */
function presence(el, p, { dy = 0, scale = 0 } = {}) {
  el.style.opacity = String(clamp(p));
  el.style.translate = dy ? `0 ${q((1 - p) * dy)}px` : '';
  el.style.scale = scale ? String(1 + (1 - p) * scale) : '';
}

/** The frame at t. ghost (0…1) scales the autoplay's cursor: it steps aside while the visitor drives. */
function seek(t, ghost = 1) {
  /* The word: selected by the double-click, typed over, and back to the copy's own at the loop's end */
  const typed = clamp(Math.floor((t - T.type) / CH) + 1, 0, NEW.length);
  const shown = t < T.type || t >= T.swap ? OLD : NEW.slice(0, typed);
  const word = $('#word');
  if (M.shown !== shown) { word.textContent = shown; M.shown = shown; }
  word.classList.toggle('is-sel', t >= T.dbl[1] && t < T.type);
  $('#caret').style.display = t >= T.type && t < T.mark - 0.1 ? '' : 'none';
  $('#note').style.opacity = String(1 - on(t, T.swap - 0.2, T.swap, QUICK));

  /* The edit, marked */
  const markP = on(t, T.mark, T.reset);
  presence($('#mk-you'), markP);
  const editP = on(t, T.mark + 0.1, T.reset);
  const edit = $('#edit');
  edit.style.opacity = String(clamp(editP));
  edit.style.translate = `0 ${q((1 - step(t - (T.mark + 0.1), POP)) * 8)}px`;
  edit.style.scale = String(mix(0.9, 1, step(t - (T.mark + 0.1), POP)));

  /* The lesson, and its Confirm turning into ✓ Confirmed */
  presence($('#lesson'), on(t, T.lesson, T.reset), { dy: 26, scale: -0.03 });
  const okK = step(t - T.confirm, SP) - step(t - (T.reset + 0.5), SP);
  const fadeK = step(t - T.confirm, FADE) - step(t - (T.reset + 0.5), FADE);
  const act = $('#ls-act');
  act.style.width = `${q(mix(M.confirm, M.ok, okK))}px`;
  act.style.background = `rgb(${q(mix(75, 27, fadeK))} ${q(mix(107, 122, fadeK))} ${q(mix(243, 79, fadeK))} / ${mix(1, 0.1, fadeK).toFixed(3)})`;
  $('#ls-confirm').style.opacity = String(clamp(1 - fadeK));
  $('#ls-ok').style.opacity = String(clamp(step(t - (T.confirm + 0.07), FADE) - step(t - (T.reset + 0.5), FADE)));
  // The cover's second line, grey until the lesson is confirmed, then the lesson's blue: learned.
  if (layoutName === 'cover') {
    const k = step(t - T.confirm, FADE) - step(t - T.reset, FADE);
    $('#slogan-2').style.color = `rgb(${q(mix(138, 75, k))} ${q(mix(138, 107, k))} ${q(mix(146, 243, k))})`;
  }

  /* The plugin: the next run re-sends the goal, ticks the plan off again, and reports with the lesson */
  if (!$('#panel').hidden) {
    const bump = on(t, T.run, T.run + 0.16, QUICK);
    $('#goal').style.scale = String(1 - 0.05 * bump);
    [...$('#plan').children].forEach((li, i) => {
      const done = 1 - on(t, T.run, T.ticks[i], FADE);
      const b = li.querySelector('b');
      b.style.opacity = String(clamp(done));
      b.style.scale = String(mix(0.4, 1, t < T.ticks[i] ? done : step(t - T.ticks[i], POP)));
      li.querySelector('u').style.opacity = String(clamp(on(t, i ? T.ticks[i - 1] : T.run + 0.1, T.ticks[i], QUICK)));
    });
    // One after the other, never both at once: the old report leaves quickly before the new one comes, and back.
    presence($('#report-a'), 1 - (step(t - (T.report - 0.28), QUICK) - step(t - (T.reset + 0.24), FADE)), { dy: -8 });
    presence($('#report-b'), step(t - T.report, FADE) - step(t - T.reset, QUICK), { dy: 12 });
    const chip = $('#chip');
    chip.style.opacity = String(clamp(on(t, T.chip, T.reset)));
    chip.style.scale = String(mix(0.6, 1, step(t - T.chip, POP)));
    const draw = step(t - T.link, { w: 9, z: 1 });
    $('#link-mask').style.strokeDashoffset = String(1 - draw);
    $('#link').style.opacity = String(clamp(1 - step(t - T.reset, FADE)));
    $('#link-dot').style.opacity = String(clamp(on(t, T.link + 0.35, T.reset)));
  }

  /* The cursor: in, to the word, aside while typing, to Confirm, out */
  const cursor = $('#cursor');
  const keysX = [[0, M.park.x], [T.enter, M.at.x], [T.type - 0.05, M.aside.x], [T.toOk, M.okAt.x], [T.leave, M.park.x]];
  const keysY = [[0, M.park.y], [T.enter, M.at.y], [T.type - 0.05, M.aside.y], [T.toOk, M.okAt.y], [T.leave, M.park.y]];
  const cx = tr(t, keysX, MOVE);
  const cy = tr(t, keysY, MOVE);
  cursor.style.translate = `${q(cx - 5)}px ${q(cy - 3)}px`;
  cursor.style.opacity = String(clamp(on(t, T.enter - 0.05, T.leave + 0.3) * ghost));
  const press = CLICKS.reduce((p, tc) => p + on(t, tc - 0.05, tc + 0.08, { w: 40, z: 1 }), 0);
  cursor.style.scale = String(1 - 0.14 * clamp(press));
  const ring = $('#ring');
  const last = CLICKS.filter(tc => tc <= t).pop();
  const since = last === undefined ? 9 : t - last;
  ring.style.opacity = String(since < 0.45 ? 0.9 * (1 - since / 0.45) : 0);
  ring.style.scale = String(0.4 + 1.1 * clamp(since / 0.45));
}

/* ---------- Run ---------- */
function build() {
  text();
  layout();
  if (K > 0) measure();
}

function inView() {
  try {
    const frame = window.frameElement;
    if (!frame) return document.visibilityState === 'visible';
    const r = frame.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < window.parent.innerHeight && window.parent.document.visibilityState === 'visible';
  } catch { return true; }
}

if (!parentRoot && layoutName === 'hero') document.body.style.background = '#fff';
await document.fonts.ready.catch(() => {});
await $('#screen').decode().catch(() => {});
build();
window.seek = seek;
window.D = D;

const hold = layoutName === 'cover' || reducedMotion;
const fixed = params.has('pause') || params.has('t') ? Number(params.get('t') || 0) : null;
let last = PAYOFF;
let lastGhost = 1;
const draw = (t, ghost = 1) => { if (K > 0) { last = t; lastGhost = ghost; seek(t, ghost); } document.documentElement.dataset.ready = '1'; };
addEventListener('resize', () => { build(); draw(last, lastGhost); });
if (parentRoot) {
  new MutationObserver(() => { const now = pageLang(); if (now !== lang) { lang = now; build(); draw(last, lastGhost); } })
    .observe(parentRoot, { attributes: true, attributeFilter: ['data-locale', 'lang'] });
}

if (hold) draw(fixed ?? PAYOFF);
else if (fixed !== null) draw(fixed);
else play();

/* ---------- Your turn ----------
   The loop plays on its own until the visitor acts. A click on the security note is the designer's double-click: the
   scene winds back to it (or plays on round the loop's end, whichever is nearer), MasterCard is typed in, and the
   lesson waits for the visitor's Confirm. Confirm plays the next run, and the payoff holds for a while before the loop
   takes over again; so does a lesson left unconfirmed, and then the autoplay's cursor confirms it. While the visitor
   drives, that cursor steps aside. Hovering the phone shows the invitation; the note and Confirm take the pointer.
   In the case study the iframe takes no pointer events (the page scrolls through it, and the title stays selectable):
   the hero section's own events are read here and hit-tested against the targets' boxes. */
function play() {
  const RATE = 6;                      // winding back or on, against the clock
  const WAIT = T.confirm - 0.3;        // the lesson in, waiting for Confirm
  const END = 7.6;                     // the next run's report, and its link to the lesson
  const AFTER = { wait: 9, end: 5 };   // seconds held before the loop takes over again
  const frameEl = window.frameElement;
  const host = frameEl ? frameEl.closest('.case-hero') || frameEl.parentElement : document.documentElement;
  const pointer = { cx: 0, cy: 0, in: false };
  let t = 0;
  let mode = 'auto';                   // auto | back | on (to the double-click) | play (to `stop`) | held
  let stop = WAIT;
  let since = 0;                       // seconds in the current mode
  let turn = false;                    // the visitor's edit, until their Confirm
  let ghost = 1;
  const ease = { hint: 0, word: 0 };

  const local = () => {
    const f = frameEl ? frameEl.getBoundingClientRect() : { left: 0, top: 0 };
    return { x: pointer.cx - f.left, y: pointer.cy - f.top };
  };
  const hit = (sel, p, pad = 0) => {
    const r = $(sel).getBoundingClientRect();
    return p.x >= r.left - pad && p.x <= r.right + pad && p.y >= r.top - pad && p.y <= r.bottom + pad;
  };
  const confirmable = () => t >= T.lesson + 0.3 && t < T.confirm;
  const onConfirm = p => confirmable() && hit('#ls-act', p, 8);
  const onNote = p => !turn && hit('#note', p, 8);
  const go = (next, to) => { mode = next; if (to !== undefined) stop = to; since = 0; };

  const press = p => {
    if (onConfirm(p)) { turn = false; t = T.confirm; go('play', END); return true; }
    if (onNote(p)) {
      turn = true;
      if (t <= T.dbl[1]) { t = T.dbl[1]; go('play', WAIT); }
      else go(t >= T.reset ? 'on' : 'back');
      return true;
    }
    return false;
  };
  const track = e => { pointer.cx = e.clientX; pointer.cy = e.clientY; };
  host.addEventListener('pointermove', e => { track(e); pointer.in = e.pointerType !== 'touch'; });
  host.addEventListener('pointerleave', () => { pointer.in = false; });
  // A double-click on the note would select the page's text around the frame.
  host.addEventListener('mousedown', e => { track(e); const p = local(); if (onNote(p) || onConfirm(p) || (turn && hit('#note', p, 8))) e.preventDefault(); });
  host.addEventListener('click', e => { track(e); press(local()); });

  let prev = performance.now();
  requestAnimationFrame(function frame(now) {
    const dt = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    if (inView() && K > 0) {
      since += dt;
      if (mode === 'auto') t = (t + dt) % D;
      else if (mode === 'back') { t -= dt * RATE; if (t <= T.dbl[1]) { t = T.dbl[1]; go('play', WAIT); } }
      else if (mode === 'on') { t += dt * RATE; if (t >= D) { t = T.dbl[1]; go('play', WAIT); } }
      else if (mode === 'play') { t += dt; if (t >= stop) { t = stop; go('held'); } }
      else if (mode === 'held' && since > (t >= END ? AFTER.end : AFTER.wait)) { turn = false; go('auto'); }
      const k = 1 - Math.exp(-dt * 14);
      ghost += ((mode === 'auto' ? 1 : 0) - ghost) * k;
      draw(t, ghost);

      // The pointer's targets, and the invitation while the scene is the loop's (or the visitor's run is over)
      const p = local();
      const idle = mode === 'auto' || (mode === 'held' && t >= END && since > 1.5);
      const overNote = pointer.in && onNote(p);
      const overOk = pointer.in && onConfirm(p);
      host.style.cursor = overNote || overOk ? 'pointer' : '';
      const overPhone = hit('#screen-box', p) && !hit('#lesson', p) && !(L.panel && hit('#panel', p));
      ease.hint += ((pointer.in && idle && overPhone ? 1 : 0) - ease.hint) * k;
      ease.word += ((overNote && idle ? 1 : 0) - ease.word) * k;
      const hint = $('#hint');
      hint.style.opacity = ease.hint < 0.01 ? '0' : ease.hint.toFixed(3);
      hint.style.translate = `0 ${q((1 - ease.hint) * 5)}px`;
      $('#word').style.boxShadow = ease.word < 0.01 ? '' : `0 0 0 1.5px rgb(75 107 243 / ${(0.9 * ease.word).toFixed(3)})`;
      // Confirm, waiting for the visitor: a slow ring
      const waiting = turn && mode === 'held' && t < T.confirm;
      const ph = (since % 1.5) / 1.5;
      $('#ls-act').style.boxShadow = waiting ? `0 0 0 ${q(1 + 8 * ph)}px rgb(75 107 243 / ${(0.4 * (1 - ph)).toFixed(3)})` : '';
    }
    requestAnimationFrame(frame);
  });
}
