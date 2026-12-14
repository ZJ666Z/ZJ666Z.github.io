/* Home intro — "Tile by tile".
   Who you are, then one beat per capability: its tile blooms into a small artifact
   that shows the work, beside the claim (the capability, what you owned, one number),
   then folds back into its tile of the hero graphic. In the finale the tiles fuse, the stage lands exactly on the real
   hero card and the page takes over. Everything drawn is a pure function of t
   (seek); the driver only advances the clock, and warps it when skipping. */
(() => {
  const root = document.documentElement;
  const data = window.ZijiezIntro;
  const card = document.querySelector('.hero__card');
  const graphic = document.querySelector('.hero__graphic');
  const heroH1 = document.querySelector('.hero__text h1');
  const heroLede = document.querySelector('.hero__lede');
  const heroCreds = document.querySelector('.hero__creds');
  const heroCredItems = [...document.querySelectorAll('.hero__cred')];
  const heroBtnWrap = document.querySelector('.hero__card > .fx-up');
  const heroBtn = heroBtnWrap?.querySelector('.btn');
  const params = new URLSearchParams(location.search);
  const SEEK = params.get('intro') === 'seek';
  if (!data || !card || !graphic || !heroBtn || !document.body.classList.contains('page-home')) {
    root.classList.remove('intro-play');
    return;
  }

  /* ---------- math ---------- */
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const smooth = u => (u = clamp(u), u * u * (3 - 2 * u));
  const rgb = c => `rgb(${c.map(v => Math.round(clamp(v, 0, 255))).join(',')})`;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const BEAT = 60 / data.bpm;
  const SP = {
    shape: { r: 0.46, z: 0.84 }, fast: { r: 0.26, z: 0.86 }, fold: { r: 0.24, z: 0.95 },
    pop: { r: 0.22, z: 0.72 }, press: { r: 0.12, z: 1 }, color: { r: 0.17, z: 1 },
    cam: { r: 0.7, z: 0.94 }, camSlow: { r: 0.95, z: 0.97 }, content: { r: 0.24, z: 0.95 },
    lead: { r: 0.26, z: 0.8 }, trail: { r: 0.55, z: 0.86 }, fly: { r: 0.4, z: 0.86 }, flyTrail: { r: 0.62, z: 0.88 },
    snap: { r: 0.4, z: 0.8 }, bloom: { r: 0.34, z: 0.82 }, fuse: { r: 0.42, z: 0.9 },
  };
  // Closed-form step response of a damped spring (response r in s, damping ratio z).
  function step(t, s) {
    if (t <= 0) return 0;
    if (!s) return 1;
    const w = 2 * Math.PI / s.r, z = s.z;
    if (z < 1) {
      const wd = w * Math.sqrt(1 - z * z);
      return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t));
    }
    return 1 - Math.exp(-w * t) * (1 + w * t);
  }
  const decay = (t, s) => 1 - step(t, s);
  // Landing curve: a critically damped spring normalised to arrive exactly at D.
  const LAND = { r: 0.42, z: 1 };
  const land = (u, D = 0.5) => u <= 0 ? 0 : u >= D ? 1 : step(u, LAND) / step(D, LAND);

  /* A value that changes target many times is the sum of one spring per change. */
  class Track {
    constructor(v0) { this.v0 = v0; this.keys = []; this.k = []; }
    to(t, v, s = SP.shape) { this.keys.push([t, v, s]); return this; }
    set(t, v) { return this.to(t, v, null); }
    done() {
      this.keys.sort((a, b) => a[0] - b[0]);
      let prev = this.v0;
      this.k = this.keys.map(([t, v, s]) => { const k = [t, v - prev, s, prev]; prev = v; return k; });
      return this;
    }
    at(t) { let v = this.v0; for (const [tk, d, s] of this.k) if (d && t > tk) v += d * step(t - tk, s); return v; }
    before(tk) { const k = this.k.find(k => Math.abs(k[0] - tk) < 1e-9); return k ? k[3] : this.v0; }
  }
  class ColorTrack {
    constructor(c0) { this.ch = c0.map(v => new Track(v)); }
    to(t, c, s = SP.color) { this.ch.forEach((tr, i) => tr.to(t, c[i], s)); return this; }
    set(t, c) { this.ch.forEach((tr, i) => tr.set(t, c[i])); return this; }
    done() { this.ch.forEach(tr => tr.done()); return this; }
    at(t) { return this.ch.map(tr => tr.at(t)); }
  }
  // Content visibility with its own enter and exit timing.
  function win(t, tin, tout, o = {}) {
    const din = o.din ?? 0.05, dout = o.dout ?? 0.09;
    const a = Math.min(1, step(t - tin - din, o.rs ?? SP.content));
    const b = tout == null ? 0 : smooth((t - tout) / dout);
    return clamp(a * (1 - b));
  }
  function fx(el, v, blur = 8) {
    el.style.opacity = v.toFixed(4);
    const b = (1 - v) * blur;
    el.style.filter = b > 0.04 ? `blur(${b.toFixed(2)}px)` : 'none';
    el.style.visibility = v < 0.003 ? 'hidden' : 'visible';
  }
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = s => ((ax * s + bx) * s + cx) * s, Y = s => ((ay * s + by) * s + cy) * s;
    return u => { u = clamp(u); let s = u; for (let i = 0; i < 8; i++) { const d = (3 * ax * s + 2 * bx) * s + cx; if (Math.abs(d) < 1e-6) break; s = clamp(s - (X(s) - u) / d); } return Y(s); };
  }
  const moveEase = bezier(0.42, 0, 0.12, 1);
  const sweepEase = bezier(0.5, 0, 0.1, 1);

  /* ---------- copy ---------- */
  const zh = () => window.__zijiezLocale === 'zh';
  const L = o => o == null ? '' : typeof o === 'object' ? (zh() && o.zh) || o.en : String(o);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* ---------- palette ---------- */
  const WHITE = [255, 255, 255], TILE = hex('#1A1A1A'), STAGE = hex('#111112'), CARD = hex('#1a1a1a');
  const ACC = hex('#4b6bf3'), ACC2 = hex('#6488ff');

  /* ---------- DOM ---------- */
  const make = html => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; };
  const overlay = make(`<div class="zi" data-i18n-ignore>
    <div class="zi__scene" aria-hidden="true">
      <div class="zi__stage"><div class="zi__dots"></div><div class="zi__world"></div></div>
      <div class="zi__hud">
        <div class="zi__cap"><span class="zi__year"><span class="zi-sw"><span></span><span></span></span></span><span class="zi__captext"><span class="zi-sw"><span></span><span></span></span></span></div>
        <div class="zi__line"><div class="zi__track"></div><div class="zi__fill"></div><div class="zi__head"></div></div>
      </div>
      <div class="zi__skip"><span class="zi__skiptext"></span><span class="zi__esc"></span></div>
      <svg class="zi__cursor" viewBox="0 0 24 24" width="28" height="28"><path d="M5.5 3.2v15.4c0 .55.65.84 1.05.46l3.55-3.3 2.45 5.55c.18.41.66.6 1.07.42l1.83-.8c.41-.18.6-.66.42-1.07l-2.43-5.46h4.86c.56 0 .84-.67.45-1.07L6.54 2.73c-.4-.4-1.04-.12-1.04.47z" fill="#111" stroke="#fff" stroke-width="1.35" stroke-linejoin="round"/></svg>
    </div>
    <button class="zi__sound" type="button" aria-pressed="false"><span class="zi__bars"><i></i><i></i><i></i><i></i></span><span class="zi__soundtext"></span></button>
  </div>`);
  const Q = s => overlay.querySelector(s);
  // A phone has no pointer and no Esc key: the cursor becomes a fingertip, the hint says to tap.
  const TOUCH = matchMedia('(hover: none)').matches;
  const stageEl = Q('.zi__stage'), world = Q('.zi__world'), dots = Q('.zi__dots');
  const cursorEl = Q('.zi__cursor'), hud = Q('.zi__hud'), skipEl = Q('.zi__skip'), soundBtn = Q('.zi__sound');
  const TIP = TOUCH ? [14, 14] : [6.4, 3.7];   // the point that presses, in the cursor's own pixels
  if (TOUCH) {
    cursorEl.innerHTML = '<circle cx="12" cy="12" r="8.5" fill="rgba(255,255,255,.32)" stroke="#fff" stroke-width="1.5"/>';
    cursorEl.classList.add('zi__cursor--touch');
  }
  const add = (parent, html) => { const el = make(html); parent.appendChild(el); return el; };

  /* Swapping text: its own exit and enter, a short roll with blur. */
  function swapper(el, dy = 8) {
    const [A, B] = el.children; let ca = null, cb = null, entries = [];
    const f = t => {
      let i = -1;
      for (let k = 0; k < entries.length; k++) if (entries[k][0] <= t) i = k;
      const prev = i > 0 ? entries[i - 1][1] : '', cur = i >= 0 ? entries[i][1] : '';
      if (ca !== prev) { A.innerHTML = prev; ca = prev; }
      if (cb !== cur) { B.innerHTML = cur; cb = cur; }
      const dt = i >= 0 ? t - entries[i][0] : 0;
      const out = i >= 0 ? smooth(dt / 0.12) : 1, inn = i >= 0 ? Math.min(1, step(dt - 0.05, SP.content)) : 0;
      A.style.opacity = 1 - out; A.style.transform = `translateY(${-dy * out}px)`;
      A.style.filter = out > 0.01 && out < 0.99 ? `blur(${(out * 5).toFixed(2)}px)` : 'none';
      B.style.opacity = inn; B.style.transform = `translateY(${dy * (1 - inn)}px)`;
      B.style.filter = inn < 0.99 ? `blur(${((1 - inn) * 5).toFixed(2)}px)` : 'none';
      return i;
    };
    f.set = e => { entries = e.sort((a, b) => a[0] - b[0]); };
    return f;
  }

  /* ---------- the hero graphic, split into tiles and stars ---------- */
  const tiles = new Map(); const stars = [];
  const tileSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  tileSvg.setAttribute('viewBox', '0 0 800 600'); tileSvg.setAttribute('width', '800'); tileSvg.setAttribute('height', '600');
  tileSvg.setAttribute('class', 'zi__tiles');
  async function loadTiles() {
    const src = graphic.currentSrc || graphic.src;
    const txt = await (await fetch(src)).text();
    const doc = new DOMParser().parseFromString(txt, 'image/svg+xml');
    const NS = 'http://www.w3.org/2000/svg';
    const probe = document.createElementNS(NS, 'svg');
    probe.setAttribute('style', 'position:absolute;left:-9999px;top:0;width:800px;height:600px');
    probe.setAttribute('viewBox', '0 0 800 600');
    document.body.appendChild(probe);
    const bbox = d => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); probe.appendChild(p); const b = p.getBBox(); p.remove(); return b; };
    const pieces = [];
    for (const p of doc.querySelectorAll('path')) {
      const d = p.getAttribute('d'), fill = p.getAttribute('fill');
      // One path holds a row of edge half-stars; each should grow from its own vertex.
      // Icons also have several subpaths, but those are holes and must stay together.
      const b = bbox(d), subs = d.match(/M[^M]+/g);
      const row = (b.width > 250 && b.height < 150) || (b.height > 250 && b.width < 150);
      if (row && subs.length > 1) subs.forEach(s => pieces.push({ d: s, fill, b: bbox(s) }));
      else pieces.push({ d, fill, b });
    }
    probe.remove();
    const near = (v, m) => Math.abs(v / m - Math.round(v / m)) < 0.01;
    const defs = document.createElementNS(NS, 'defs'); tileSvg.appendChild(defs);
    const cellsG = document.createElementNS(NS, 'g'), veilsG = document.createElementNS(NS, 'g'), starsG = document.createElementNS(NS, 'g');
    tileSvg.append(cellsG, veilsG, starsG);
    const cell = (c, r) => {
      const key = `${c},${r}`;
      if (!tiles.has(key)) tiles.set(key, { key, c, r, cx: 100 + 200 * c, cy: 100 + 200 * r, base: [], icon: [], color: TILE });
      return tiles.get(key);
    };
    for (const pc of pieces) {
      const { x, y, width: w, height: h } = pc.b;
      const full = Math.abs(w - 200) < 1 && Math.abs(h - 200) < 1;
      if (full && near(x, 200) && near(y, 200)) {
        const tl = cell(Math.round(x / 200), Math.round(y / 200));
        tl.base.push(pc); tl.color = pc.fill.toLowerCase() === 'white' ? WHITE : hex(pc.fill.length === 7 ? pc.fill : '#1A1A1A');
      } else if (full || (Math.abs(w - 200) < 1 && Math.abs(h - 100) < 1) || (Math.abs(w - 100) < 1 && Math.abs(h - 200) < 1)) {
        let vx = x + w / 2, vy = y + h / 2;
        if (h < 150) vy = y < 1 ? 0 : y + h;
        if (w < 150) vx = x < 1 ? 0 : x + w;
        stars.push({ ...pc, vx, vy });
      } else {
        const tl = cell(Math.floor((x + w / 2) / 200), Math.floor((y + h / 2) / 200));
        tl.icon.push(pc);
      }
    }
    const pathEl = pc => `<path d="${pc.d}" fill="${pc.fill}"/>`;
    for (const tl of tiles.values()) {
      const id = `zi-clip-${tl.c}-${tl.r}`;
      const cp = document.createElementNS(NS, 'clipPath'); cp.setAttribute('id', id);
      cp.innerHTML = `<circle cx="${tl.cx}" cy="${tl.cy}" r="0"/>`;
      defs.appendChild(cp);
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('clip-path', `url(#${id})`);
      g.innerHTML = `<g>${tl.base.map(pathEl).join('')}</g><g class="zi__ticon">${tl.icon.map(pathEl).join('')}</g>`;
      cellsG.appendChild(g);
      // Earned tiles rest behind a stage-coloured veil, a touch larger than the tile.
      const veil = document.createElementNS(NS, 'circle');
      veil.setAttribute('cx', tl.cx); veil.setAttribute('cy', tl.cy); veil.setAttribute('r', 0); veil.setAttribute('fill', '#111112');
      veilsG.appendChild(veil);
      Object.assign(tl, { g, veil, clip: cp.firstElementChild, iconEl: g.lastElementChild, iconMarkup: tl.icon.map(pathEl).join('') });
    }
    for (const st of stars) {
      st.el = document.createElementNS(NS, 'path');
      st.el.setAttribute('d', st.d); st.el.setAttribute('fill', st.fill);
      starsG.appendChild(st.el);
    }
  }

  /* ---------- timeline ---------- */
  let TL = null, M = null;   // timeline, measured layout
  const actors = [0, 1].map(() => {
    const el = add(world, '<div class="zi__actor"><div class="zi__inner"></div></div>');
    return { el, inner: el.firstElementChild };
  });
  const topEl = add(world, '<div class="zi__top"></div>');
  const selEl = add(world, `<div class="zi__sel"><div class="zi__selname">Card</div><div class="zi__selol"></div>
    <i class="zi__selh"></i><i class="zi__selh"></i><i class="zi__selh"></i><i class="zi__selh"></i><i class="zi__selr"></i><div class="zi__selbadge"></div></div>`);
  world.prepend(tileSvg);
  const hudFill = Q('.zi__fill'), hudHead = Q('.zi__head');
  // The claim lives in screen space, one layout for every beat: label and role, the number, what the number is.
  const claimEl = Q('.zi__scene').insertBefore(make(`<div class="zi-claim">
    <div class="zi-cl-head"><span class="zi-sw"><span></span><span></span></span></div>
    <div class="zi-cl-num"><span class="zi-sw"><span></span><span></span></span></div>
    <div class="zi-cl-sub"><span class="zi-sw"><span></span><span></span></span></div></div>`), cursorEl);
  const clHead = swapper(claimEl.querySelector('.zi-cl-head .zi-sw'), 10);
  const clNum = swapper(claimEl.querySelector('.zi-cl-num .zi-sw'), 16), clSub = swapper(claimEl.querySelector('.zi-cl-sub .zi-sw'), 8);
  const capYear = swapper(Q('.zi__year .zi-sw'), 6), capText = swapper(Q('.zi__captext .zi-sw'), 6);
  const clRows = ['head', 'num', 'sub'].map(k => claimEl.querySelector(`.zi-cl-${k}`));
  // The hand-over: the last number flies into the hero line and becomes its last highlighted phrase.
  const flyEl = Q('.zi__scene').insertBefore(make('<div class="zi-fly"><span class="zi-fly-num"></span><span class="zi-fly-word"><span></span></span></div>'), cursorEl);
  const flyNum = flyEl.firstElementChild, flyWord = flyEl.lastElementChild;

  function measure() {
    const vw = innerWidth, vh = innerHeight, portrait = vh > vw * 1.05;
    const r = el => { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
    return { vw, vh, portrait, card: r(card), graphic: r(graphic), btn: r(heroBtn), radius: parseFloat(getComputedStyle(card).borderTopLeftRadius) || 32 };
  }
  const fit = (w, h) => {
    const fx = M.portrait ? 0.94 : 0.6, fy = M.portrait ? 0.44 : 0.54;
    return clamp(Math.min(fx * M.vw / w, fy * M.vh / h), 0.45, 3.4);
  };

  function build() {
    M = measure();
    overlay.classList.toggle('zi--pt', M.portrait);   // phone: artifact on top, the claim below (intro.css)
    const chapters = data.chapters;
    const tl = TL = {
      cam: { x: new Track(0), y: new Track(0), ls: new Track(0) }, claimY: new Track(null),
      actors: actors.map(() => ({ x: new Track(0), y: new Track(0), w: new Track(0), h: new Track(0), r: new Track(0), col: new ColorTrack(WHITE), vis: [], edge: [] })),
      layers: [], updates: [], cursor: [], cursorVis: [], press: [], cues: [], caps: [], tiles: new Map(), stars: [],
    };
    actors.forEach(a => (a.inner.innerHTML = '')); topEl.innerHTML = '';
    layoutClaim();
    let S = 0; const starts = [];
    chapters.forEach(ch => { starts.push(S); S += ch.beats * BEAT; });
    const F = tl.F = S;
    tl.END = F + 2.1;

    const camKey = (t, x, y, w, h, s = SP.cam) => camKeyS(t, x, y, fit(w, h), s);
    const camKeyS = (t, x, y, sc, s = SP.cam) => { tl.cam.x.to(t, x, s); tl.cam.y.to(t, y, s); tl.cam.ls.to(t, Math.log(sc), s); };
    // Frame a beat: the artifact on the left, centred on the beat's own claim (its role may run one line or two);
    // on a phone, the artifact centred in the room above that claim.
    const artCam = (t, C, w, h, s = SP.cam, i = 0) => {
      const B = tl.claimBox, cl = B.beats[i]; let sc, sx, sy, y = B.numTop;
      if (M.portrait) {
        sc = clamp(Math.min(0.88 * M.vw / (w + 24), cl.room / (h + 24)), 0.45, 1.6);
        const ah = h * sc, top = B.Yc - (ah + B.G + cl.cv) / 2;
        sx = M.vw / 2; sy = top + ah / 2; y = top + ah + B.G + cl.head + B.hgap;
      } else {
        const right = B.left - 72, room = right - Math.max(48, M.vw * 0.06);
        sc = clamp(Math.min(room / (w + 24), 0.58 * M.vh / (h + 40)), 0.45, 1.4); sx = right - (w + 24) * sc / 2; sy = cl.cy;
      }
      camKeyS(t, C[0] - (sx - M.vw / 2) / sc, C[1] - (sy - M.vh / 2) / sc, sc, s);
      claimAt(t, y, s);
    };
    // The claim's top (its number row) follows the camera's spring; the last beat's is the one the number flies from.
    const claimAt = (t, y, s) => {
      const B = tl.claimBox; y = Math.round(y);
      if (tl.claimY.v0 == null) tl.claimY.v0 = y; else tl.claimY.to(t, y, s);
      B.numTop = y; B.y0 = y - B.hgap - B.headMax - 24; B.y1 = y + B.size + B.subH + 24;
    };
    const first = tiles.get(chapters[0].cell.join(','));
    tl.cam.x.v0 = first.cx; tl.cam.y.v0 = first.cy; tl.cam.ls.v0 = Math.log(fit(190, 190));
    tl.dot = [first.cx, first.cy];

    const heads = [], nums = [], subs = [];
    let prevLeave = 0, prev = null;
    chapters.forEach((ch, i) => {
      const tile = tiles.get(ch.cell.join(','));
      const ctx = { ch, i, S: starts[i], E: starts[i] + ch.beats * BEAT, A: tl.actors[i % 2], el: actors[i % 2], tile, C: [tile.cx, tile.cy], prev, arrive: prevLeave, artCam: (t, C, w, h, s) => artCam(t, C, w, h, s, i) };
      const out = scenes[ch.scene](ctx);
      tl.tiles.set(tile.key, { appear: out.swap, iconBlur: out.iconBlur !== false });
      // The claim: label and role roll in with the beat, the number once the artifact has made its point.
      const c = ch.claim, h0 = out.head ?? ctx.S + 0.04;
      heads.push([h0, headHtml(c)]);
      if (i) nums.push([h0, '']), subs.push([h0, '']);
      nums.push([out.num, valueHtml(c)]); subs.push([out.num + 0.06, esc(L(c.sub))]);
      if (c.count) tl.count = { t: out.num + 0.1, from: c.count[0], to: c.count[1] };
      tl.caps.push([ctx.S, ch.year ?? '', L(c.label)]);
      prevLeave = out.leave; prev = { ...ctx, ...out };
    });
    clHead.set(heads); clNum.set(nums); clSub.set(subs);

    /* finale: the rest of the tiles bloom, every star grows, the stage lands on the card */
    tl.fly = layoutFly(chapters.at(-1).claim, F);
    if (tl.fly) {
      // The graphic assembles beside the phrase, never on top of it: above it where that keeps it big enough (it is
      // where the graphic lands, and the number's path stays clear), else to its right.
      const r = tl.fly.box, pad = 56, edge = Math.max(40, M.vw * 0.04), top = Math.max(48, M.vh * 0.06), sc0 = fit(940, 720);
      const room = [
        [r.left + r.width + pad, M.vw - edge, top, M.vh - top],   // to the right
        [M.vw * 0.03, M.vw * 0.97, top, r.top - pad],             // above
      ].map(([x0, x1, y0, y1]) => ({ x0, x1, y0, y1, sc: Math.min(sc0, (x1 - x0) / 940, (y1 - y0) / 720) }));
      const R = M.portrait || room[1].sc >= 0.8 * room[0].sc ? room[1] : room[0];
      camKeyS(F + 0.12, 400 - ((R.x0 + R.x1) / 2 - M.vw / 2) / R.sc, 300 - ((R.y0 + R.y1) / 2 - M.vh / 2) / R.sc, R.sc, SP.cam);
      tl.cues.push([tl.fly.t0, 'sweep', 0.45]);
    } else camKey(F + 0.12, 400, 300, 940, 720, SP.cam);
    const claimed = new Set(chapters.map(c => c.cell.join(',')));
    const skills = data.finale.map(c => c.join(',')).filter(k => tiles.has(k) && !claimed.has(k));
    for (const k of tiles.keys()) if (!claimed.has(k) && !skills.includes(k)) skills.push(k);
    skills.forEach((k, j) => { tl.tiles.set(k, { appear: F + 0.5 + j * BEAT / 4, bloom: true, iconBlur: true }); tl.cues.push([F + 0.5 + j * BEAT / 4, 'tick3', 0.7 + j * 0.08]); });
    tl.fuse = F + 0.94;
    stars.map(st => st).sort((a, b) => (a.vx + a.vy) - (b.vx + b.vy)).forEach((st, j) => tl.stars.push({ st, t: tl.fuse + j * 0.018 }));
    tl.land = F + 1.0; tl.swap = F + 1.5;
    tl.caps.push([F, 'Now', L(data.now)]);
    tl.cues.push([F + 0.94, 'fuse', 0.8], [F + 1.0, 'land', 0.9], [F + 1.75, 'ding', 0.8]);

    tl.years = chapters.map(c => L(c.claim.label)).concat(['Now']);
    tl.starts = starts.concat([F]);

    if (tl.claimY.v0 == null) tl.claimY.v0 = tl.claimBox.numTop;
    for (const tr of [tl.cam.x, tl.cam.y, tl.cam.ls, tl.claimY]) tr.done();
    tl.actors.forEach(a => ['x', 'y', 'w', 'h', 'r', 'col'].forEach(k => a[k].done()));
    tl.cursor.sort((a, b) => a.t0 - b.t0);
    capYear.set(tl.caps.map(c => [c[0], esc(c[1])])); capText.set(tl.caps.map(c => [c[0], esc(c[2])]));
    buildHud();
  }

  /* Size of scene markup, laid out off-screen with the overlay's styles. */
  function measureHtml(html) {
    const el = add(Q('.zi__scene'), html);
    el.style.visibility = 'hidden'; el.style.left = '-9999px'; el.style.top = '0px';
    const r = { w: el.offsetWidth, h: el.offsetHeight };
    el.remove();
    return r;
  }

  /* The hand-over's layout: from the claim's number to the hero line's last highlighted phrase, measured on the
     page (it is laid out, just transparent). None if the phrase is missing or wraps: the number then fades. */
  function layoutFly(c, F) {
    const span = [...document.querySelectorAll('.hero__lede .accent')].filter(e => e.getClientRects().length).at(-1);
    if (!span) return null;
    const tr = heroLede.style.translate; heroLede.style.translate = '';
    const rects = span.getClientRects(), rect = rects[0];
    heroLede.style.translate = tr;
    if (rects.length !== 1) return null;
    const B = TL.claimBox, cs = getComputedStyle(span);
    flyNum.textContent = L(c.value); flyNum.style.fontSize = B.size + 'px';
    flyNum.style.left = B.left + 'px'; flyNum.style.top = B.numTop + 'px';
    const nw = flyNum.offsetWidth;
    flyNum.style.transformOrigin = `${(nw / 2).toFixed(2)}px ${(B.size / 2).toFixed(2)}px`;
    // The word is the page's own phrase, typeset the same way, then nudged onto it to the subpixel.
    const w = flyWord.firstElementChild;
    w.textContent = span.textContent;
    Object.assign(flyWord.style, {
      left: '0px', top: '0px', font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize}/${cs.lineHeight} ${cs.fontFamily}`,
      letterSpacing: cs.letterSpacing, color: cs.color, webkitFontSmoothing: cs.webkitFontSmoothing || '',
    });
    const at = w.getBoundingClientRect();
    flyWord.style.left = (rect.left - at.left) + 'px'; flyWord.style.top = (rect.top - at.top) + 'px';
    // While the stage is full screen the phrase reads large, centred on its slot; it settles to the line's size as
    // the card lands. The number arrives at that large size.
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const big = Math.min(M.portrait ? 1.6 : 1.75, (M.vw - 32) / rect.width, 2 * cx / rect.width - 0.02, 2 * (M.vw - cx) / rect.width - 0.02);
    flyWord.style.transformOrigin = `${(cx - parseFloat(flyWord.style.left)).toFixed(2)}px ${(cy - parseFloat(flyWord.style.top)).toFixed(2)}px`;
    return {
      span, rect, big, sEnd: parseFloat(cs.fontSize) * big / B.size, t0: F + 0.12,
      from: [B.left + nw / 2, B.numTop + B.size / 2], to: [cx, cy],
      box: { left: cx - rect.width * big / 2, top: cy - rect.height * big / 2, width: rect.width * big, height: rect.height * big },
    };
  }

  /* The claim's layout, in screen space. One number size for every beat: the widest value decides it. */
  const valueHtml = c => {
    let s = esc(L(c.value));
    if (c.count) { const v = String(c.count[1]), k = s.lastIndexOf(v); if (k >= 0) s = `${s.slice(0, k)}<i data-c>${v}</i>${s.slice(k + v.length)}`; }
    return s;
  };
  const headHtml = c => `<b class="zi-cl-k">${esc(L(c.label))}</b><span class="zi-cl-role">${esc(L(c.role))}</span>`;
  function layoutClaim() {
    const PT = M.portrait, cw = PT ? M.vw - 48 : Math.min(440, M.vw / 2 - 80);
    claimEl.style.width = cw + 'px';
    const numEl = claimEl.querySelector('.zi-cl-num'), base = PT ? 48 : 72;
    numEl.style.fontSize = base + 'px';
    const probe = add(numEl, '<span class="zi-cl-probe"></span>');
    let size = base;
    for (const ch of data.chapters) { probe.innerHTML = valueHtml(ch.claim); size = Math.min(size, base * cw / Math.max(1, probe.offsetWidth)); }
    probe.remove();
    size = Math.floor(size);
    numEl.style.fontSize = size + 'px'; numEl.style.height = size + 'px';
    // Each beat's head (label + one or two lines of role), measured at the claim's width.
    const hp = add(claimEl.querySelector('.zi-cl-head'), '<div style="position:absolute;left:0;right:0;bottom:0;visibility:hidden;white-space:normal"></div>');
    const heads = data.chapters.map(ch => { hp.innerHTML = headHtml(ch.claim); return hp.offsetHeight; });
    hp.remove();
    // Head → number gap and the sub line below the number (intro.css: .zi-cl-head bottom, .zi-cl-sub top + height).
    const hgap = PT ? 16 : 22, subH = PT ? 28 : 32, headMax = Math.max(...heads), G = 32;
    // Desktop: the claim centred on the screen for an average head; each artifact then centres on its own claim.
    // Phone: each beat's artifact, a gap, then its claim, centred as one group between the top and the controls;
    // the claim glides to its place with the camera (artCam → claimAt), so short and tall artifacts both centre.
    const avg = heads.reduce((a, b) => a + b, 0) / heads.length;
    const numTop = Math.round(M.vh / 2 - (size + subH - avg - hgap) / 2);
    const top0 = Math.max(20, M.vh * 0.04), bottom0 = 72, Yc = top0 + (M.vh - top0 - bottom0) / 2;
    const beats = heads.map(h => {
      const cv = h + hgap + size + subH, top = numTop - hgap - h;
      return { head: h, cv, cy: (top + numTop + size + subH) / 2, room: Math.max(120, Math.min(M.vh - top0 - bottom0 - G - cv, M.vh * 0.42, M.vw * 0.72)) };
    });
    const left = Math.round(PT ? 24 : M.vw / 2 + 40);
    claimEl.style.left = left + 'px'; claimEl.style.top = numTop + 'px';
    TL.claimBox = { left, cw, numTop, size, hgap, subH, headMax, G, Yc, beats, x0: left - 28, x1: left + cw + 28, y0: numTop - hgap - headMax - 24, y1: numTop + size + subH + 24 };
  }

  /* helpers shared by scenes */
  const bloomTo = (A, S, C, w, h, r, col, s = SP.shape) => {
    A.x.set(S - 0.001, C[0]); A.y.set(S - 0.001, C[1]);
    A.w.set(S - 0.001, 0).to(S, w, s); A.h.set(S - 0.001, 0).to(S, h, s);
    A.r.set(S - 0.001, r); A.col.set(S - 0.001, col);
  };
  const SWAP = 0.22;   // fold → tile hand-off, once the fold spring has settled
  const foldTo = (A, t, color, s = SP.fold) => { A.w.to(t, 200, s); A.h.to(t, 200, s); A.r.to(t, 100, s); A.col.to(t + 0.04, color); };
  const layer = (ctx, html, tin, tout, o = {}) => {
    const el = add(o.top ? topEl : ctx.el.inner, html);
    TL.layers.push({ el, tin, tout, o });
    return el;
  };
  const pos = (x, y) => `left:${x}px;top:${y}px`;
  const logoImg = (src, w, cls = '') => `<img class="zi-logo ${cls}" src="${esc(src)}" alt="" style="width:${w}px">`;
  const SURF = hex('#1c1c1f'), CODE = hex('#19191b');
  // A capability beat's artifact: its tile blooms into it beside the claim, and folds back before the next beat.
  function artifact(ctx, W, H, r, col, o = {}) {
    const { A, S, C, tile } = ctx, at = S + (o.at ?? 0.02), fold = ctx.E - 0.16;
    bloomTo(A, at, C, W, H, r, col);
    foldTo(A, fold, tile.color);
    A.vis.push([S, fold + SWAP, tile.key]);
    if (o.edge !== false) A.edge.push([at, fold]);
    ctx.artCam(ctx.arrive + 0.02, C, W, H);
    return fold;
  }
  // The cursor's press and a key's press share one curve.
  const pressScale = (t, at) => 1 - 0.12 * (step(t - at + 0.03, SP.press) - step(t - at - 0.06, SP.fast));

  const scenes = {
    /* Who you are: the first dot opens into where you work, studied and published, then settles into the face. */
    who(ctx) {
      const { A, S, C, tile, ch } = ctx, P = BEAT, PT = M.portrait, logos = ch.copy.logos;
      const lh = PT ? 20 : 26, gap = PT ? 18 : 26, pad = PT ? 26 : 38;
      const ws = logos.map(l => lh * l.ratio * (l.scale ?? 1));
      const W = ws.reduce((a, b) => a + b, 0) + 2 * gap * (logos.length - 1) + 2 * pad, H = PT ? 68 : 88;
      const open = S + P, fold = ctx.E - 0.2;
      A.x.set(-1, C[0]); A.y.set(-1, C[1]); A.r.set(-1, 999); A.col.set(-1, WHITE);
      A.w.set(-1, 0).to(S, 16, SP.pop).to(open, W, SP.shape);
      A.h.set(-1, 0).to(S, 16, SP.pop).to(open, H, SP.shape);
      foldTo(A, fold, tile.color);
      A.vis.push([S, fold + SWAP, tile.key]);
      let x = C[0] - W / 2 + pad, html = '';
      logos.forEach((l, k) => {
        if (k) html += `<i class="zi-a zi-c zi-who-div" style="${pos(x - gap, C[1])}"></i>`;
        html += `<img class="zi-a zi-l zi-logo" src="${esc(l.src)}" alt="" style="${pos(x, C[1])};width:${ws[k].toFixed(1)}px">`;
        x += ws[k] + 2 * gap;
      });
      layer(ctx, `<div class="zi-a" style="${pos(0, 0)}">${html}</div>`, open + 0.06, fold, { din: 0.06, dout: 0.08 });
      ctx.artCam(open - 0.12, C, W, H);
      TL.cues.push([S, 'pop', 0.8], [open, 'bloom', 0.9], [open + 0.24, 'tick2', 0.6], [fold, 'pop', 0.6]);
      return { swap: fold + SWAP, leave: fold, head: open + 0.1, num: open + 0.24 };
    },

    /* Design: a component pulled off-spec snaps back to its design token. */
    token(ctx) {
      const { A, S, C, ch } = ctx, cp = ch.copy, PT = M.portrait;
      const W = PT ? 300 : 340, H = PT ? 200 : 216, x0 = C[0] - W / 2, y0 = C[1] - H / 2, x1 = x0 + W, ix = 24;
      const fold = artifact(ctx, W, H, cp.tokenFrom[1], SURF);
      const grab = S + 0.32, rel = S + 0.82, dFrom = 12 + 1.2 * cp.tokenFrom[1], dTo = 12 + 1.2 * 41, tin = S + 0.08;
      A.r.to(rel, cp.tokenTo[1], SP.snap);
      TL.dsDrag = { grab, rel, x0, y0, x1, y1: y0 + H, dFrom, rTo: cp.tokenTo[1], rFrom: cp.tokenFrom[1], W, H, actor: ctx.i % 2 };
      // A card in skeleton: what matters here is its corner, not its copy.
      const sk = (cls, x, y, w) => layer(ctx, `<i class="zi-a zi-sk ${cls}" style="${pos(x, y)}${w ? `;width:${w}px` : ''}"></i>`, tin, fold, { din: 0.06 });
      sk('zi-sk--icon', x0 + ix, y0 + ix);
      sk('zi-sk--t', x0 + ix + 58, y0 + ix + 7, PT ? 120 : 150);
      sk('zi-sk--s', x0 + ix + 58, y0 + ix + 29, PT ? 76 : 96);
      sk('zi-sk--b', x0 + ix, y0 + 94, W - 2 * ix);
      sk('zi-sk--b', x0 + ix, y0 + 112, Math.round((W - 2 * ix) * 0.66));
      const chip = layer(ctx, `<div class="zi-a zi-chip" style="${pos(x0 + ix, y0 + H - 60)}"><span class="zi-sw"><span></span><span></span></span></div>`, tin, fold, { din: 0.06 });
      const chipSw = swapper(chip.firstElementChild, 6);
      const tokenHtml = ([n, v]) => `${esc(n)} <span class="zi-dim">· ${v}</span>`;
      chipSw.set([[tin, tokenHtml(cp.tokenFrom)], [grab, '__live__'], [rel, tokenHtml(cp.tokenTo)]]);
      TL.updates.push(t => {
        if (t < S - 0.1 || t > fold + 0.3) return;
        chipSw(t);
        const [a, b] = chip.firstElementChild.children;
        if (t >= grab && t < rel) b.innerHTML = `radius <span class="zi-dim">· ${Math.round(TL.rNow)}</span>`;
        if (a.innerHTML.includes('__live__')) a.innerHTML = 'radius <span class="zi-dim">· 41</span>';
        chip.firstElementChild.style.width = lerp(a.offsetWidth, b.offsetWidth, +b.style.opacity || 0) + 'px';
      });
      TL.selWin = [S + 0.1, fold];
      TL.cursor.push({ t0: S - 0.1, t1: grab - 0.04, to: ['w', x1 - dFrom, y0 + dFrom] });
      TL.cursor.push({ t0: grab + 0.06, t1: rel - 0.1, to: ['w', x1 - dTo, y0 + dTo] });
      TL.cursor.push({ t0: rel + 0.2, t1: fold, to: ['w', x1 + 26, y0 + H + 34] });
      TL.press.push([grab, rel]);
      TL.cursorVis.push([S - 0.12, fold + 0.04]);
      TL.cues.push([S, 'bloom', 0.7], [grab, 'click', 0.5], [rel, 'tick2', 0.9], [rel + 0.02, 'chime', 0.5], [fold, 'pop', 0.55]);
      return { swap: fold + SWAP, leave: fold, num: rel + 0.02 };
    },

    /* Engineering: the fix is typed, AI completes it, Tab accepts, ⌘↵ ships it. */
    code(ctx) {
      const { S, C, ch } = ctx, cp = ch.copy, PT = M.portrait;
      const W = PT ? 320 : 480, H = PT ? 196 : 210, LH = PT ? 26 : 30;
      const fold = artifact(ctx, W, H, 18, CODE);
      const ex0 = C[0] - W / 2, ey0 = C[1] - H / 2, tx = ex0 + 24, ty = ey0 + 62, tin = S + 0.1;
      const first = [...cp.code[0]], typeT = S + 0.14, ghostT = typeT + first.length * 0.026 + 0.06, acceptT = S + 0.62, run = S + 0.88;
      layer(ctx, `<div class="zi-a zi-file" style="${pos(ex0 + 22, ey0 + 18)}">${esc(cp.file)}</div>`, tin, fold);
      layer(ctx, `<div class="zi-a zi-ai" style="${pos(ex0 + W - 22, ey0 + 14)}">✦ AI</div>`, tin, fold);
      layer(ctx, `<div class="zi-a zi-rule zi-rule--dark" style="${pos(ex0, ey0 + 46)};width:${W}px"></div>`, tin, fold);
      const hl = s => esc(s).replace(/(\w+)=/g, '<i class="zi-at">$1</i><i class="zi-pu">=</i>').replace(/(&quot;[^&]*&quot;)/g, '<i class="zi-st">$1</i>').replace(/(\/&gt;|&lt;)/g, '<i class="zi-pu">$1</i>');
      const typed = layer(ctx, `<div class="zi-a zi-code" style="${pos(tx, ty)}">${first.map(c => `<span>${esc(c)}</span>`).join('')}<span class="zi-tabkey">Tab</span></div>`, S, fold, { din: 0 });
      const ghost = layer(ctx, `<div class="zi-a zi-code zi-ghost" style="${pos(tx, ty + LH)}">${cp.code.slice(1).map(l => `<div><span>${hl(l)}</span></div>`).join('')}</div>`, ghostT, fold, { din: 0 });
      const caret = layer(ctx, '<i class="zi-a zi-caret"></i>', typeT, run, { din: 0, dout: 0.04 });
      const runKey = layer(ctx, `<div class="zi-a zi-rt zi-runkey" style="${pos(ex0 + W - 22, ey0 + H - 42)}">⌘ ↵</div>`, acceptT + 0.08, fold);
      const bar = layer(ctx, `<div class="zi-a zi-compile" style="${pos(ex0, ey0)}"></div>`, run, fold + 0.05, { din: 0 });
      const chars = [...typed.querySelectorAll('span:not(.zi-tabkey)')], lastLine = [...ghost.querySelectorAll('span')].at(-1);
      TL.updates.push(t => {
        if (t < S - 0.1 || t > fold + 0.3) return;
        let x = 0;
        chars.forEach((s, k) => { const v = clamp((t - typeT - k * 0.026) / 0.05); s.style.opacity = v; if (v > 0.5) x = s.offsetLeft + s.offsetWidth; });
        if (t >= acceptT) x = lastLine.offsetWidth;
        caret.style.left = tx + x + 1 + 'px'; caret.style.top = (t >= acceptT ? ty + LH * (cp.code.length - 1) : ty) + (LH - 20) / 2 + 'px';
        const typing = t < ghostT + 0.06 || Math.abs(t - acceptT) < 0.12;
        caret.style.visibility = typing || ((t - typeT) % 0.5) < 0.3 ? '' : 'hidden';
        const tab = typed.querySelector('.zi-tabkey');
        tab.style.opacity = clamp((t - ghostT) / 0.08) * (1 - clamp((t - acceptT - 0.08) / 0.1));
        tab.style.transform = `scale(${pressScale(t, acceptT)})`;
        ghost.classList.toggle('zi-ghost', t < acceptT);
        runKey.style.transform = `translate(-100%,0) scale(${pressScale(t, run)})`;
        bar.style.width = (W * sweepEase(clamp((t - run) / 0.16))) + 'px';
      });
      TL.cues.push([S, 'bloom', 0.6], ...chars.map((_, k) => [typeT + k * 0.026, 'key', 0.45]), [acceptT, 'key', 0.8], [run, 'enter', 0.9], [fold, 'pop', 0.55]);
      return { swap: fold + SWAP, leave: fold, num: run + 0.06 };
    },

    /* AI: the agent plans, acts and checks by itself. */
    agent(ctx) {
      const { S, C, ch } = ctx, cp = ch.copy, PT = M.portrait;
      const W = PT ? 300 : 340, H = PT ? 196 : 206, x0 = C[0] - W / 2, y0 = C[1] - H / 2, tin = S + 0.1;
      const fold = artifact(ctx, W, H, 18, CODE);
      const steps = cp.steps.map(L), st = k => S + 0.2 + k * 0.18, done = k => st(k) + 0.16, end = done(steps.length - 1);
      layer(ctx, `<div class="zi-a zi-l zi-ag-title" style="${pos(x0 + 22, y0 + 26)}"><i>✦</i> ${esc(cp.title)}</div>`, tin, fold);
      layer(ctx, `<div class="zi-a zi-rule zi-rule--dark" style="${pos(x0, y0 + 52)};width:${W}px"></div>`, tin, fold);
      const bar = layer(ctx, `<i class="zi-a zi-compile" style="${pos(x0, y0 + 51)}"></i>`, tin, fold, { din: 0 });
      const rows = steps.map((s, k) => layer(ctx, `<div class="zi-a zi-l zi-ag-row" style="${pos(x0 + 22, y0 + 88 + k * 38)}"><svg class="zi-ag-dot" viewBox="0 0 20 20" width="20" height="20"><circle class="zi-ag-ring" cx="10" cy="10" r="8.5"/><circle class="zi-ag-spin" cx="10" cy="10" r="8.5" pathLength="100"/><circle class="zi-ag-fill" cx="10" cy="10" r="10"/><path class="zi-ag-chk" pathLength="1" d="M6 10.4l2.7 2.7L14.2 7.4"/></svg><span>${esc(s)}</span></div>`, tin + 0.04 * k, fold));
      TL.updates.push(t => {
        if (t < S - 0.1 || t > fold + 0.3) return;
        rows.forEach((r, k) => {
          r.classList.toggle('is-on', t >= st(k));
          const spin = r.querySelector('.zi-ag-spin');
          spin.style.opacity = t >= st(k) && t < done(k) + 0.06 ? 1 : 0;
          spin.style.transform = `rotate(${(((t - st(k)) * 900) % 360).toFixed(1)}deg)`;
          r.querySelector('.zi-ag-fill').style.transform = `scale(${clamp(step(t - done(k), SP.pop), 0, 1.15).toFixed(3)})`;
          r.querySelector('.zi-ag-chk').style.strokeDashoffset = (1 - sweepEase(clamp((t - done(k) - 0.04) / 0.16))).toFixed(4);
        });
        bar.style.width = (W * sweepEase(clamp((t - st(0)) / (end - st(0))))) + 'px';
      });
      TL.cues.push([S, 'bloom', 0.6], ...steps.map((_, k) => [done(k), 'tick', 0.6 + 0.08 * k]), [end + 0.04, 'chime', 0.7], [fold, 'pop', 0.55]);
      return { swap: fold + SWAP, leave: fold, num: end + 0.06 };
    },

    /* Research: the notification that the paper got in. */
    paper(ctx) {
      const { S, C, ch } = ctx, cp = ch.copy, PT = M.portrait;
      const W = PT ? 300 : 400, H = PT ? 80 : 88, x0 = C[0] - W / 2, acc = S + 0.55, tx = PT ? 96 : 116, tin = S + 0.08;
      const fold = artifact(ctx, W, H, H / 2, SURF);
      layer(ctx, `<div class="zi-a zi-l" style="${pos(x0 + (PT ? 24 : 30), C[1])}">${logoImg(cp.mark, PT ? 54 : 64, 'zi-logo--mono')}</div>`, tin, fold, { din: 0.06 });
      const title = layer(ctx, `<div class="zi-a zi-toastt" style="${pos(x0 + tx, C[1] - 20)}">${esc(L(cp.title))}<svg class="zi-okay" viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="10"/><path pathLength="1" d="M5.6 10.4l2.9 2.9 5.9-6"/></svg></div>`, tin, fold, { din: 0.06 });
      layer(ctx, `<div class="zi-a zi-toasts" style="${pos(x0 + tx, C[1] + 7)}">${esc(L(cp.sub))}</div>`, tin, fold, { din: 0.1 });
      const ok = title.querySelector('svg');
      TL.updates.push(t => {
        if (t < S - 0.1 || t > fold + 0.3) return;
        ok.style.transform = `scale(${clamp(step(t - acc, SP.pop), 0, 1.2).toFixed(3)})`;
        ok.querySelector('path').style.strokeDashoffset = (1 - sweepEase(clamp((t - acc - 0.05) / 0.22))).toFixed(4);
      });
      TL.cues.push([S, 'bloom', 0.6], [acc, 'chime', 1], [acc + 0.02, 'ding', 0.5], [fold, 'pop', 0.55]);
      return { swap: fold + SWAP, leave: fold, num: acc + 0.04 };
    },

    /* Product: every line owned at once, by name. Two groups arrive as two beats (user products, then the platform
       checkouts), so there are two things to take in, not seven; then the line the number comes from turns blue. */
    lines(ctx) {
      const { S, C, ch } = ctx, cp = ch.copy, PT = M.portrait, focus = L(cp.focus);
      const W = PT ? 324 : 480, pad = PT ? 18 : 26, tin = S + 0.08, fold = ctx.E - 0.16;
      const html = `<div class="zi-a zi-lines" style="width:${W - 2 * pad}px">${cp.groups.map(g => `<div class="zi-ln-g"><div class="zi-ln-k">${esc(L(g.label))}</div><div class="zi-ln-row">${g.items.map(it => `<span class="zi-ln-c${L(it) === focus ? ' zi-ln-c--focus' : ''}">${esc(L(it))}</span>`).join('')}</div></div>`).join('')}</div>`;
      const H = Math.round(measureHtml(html).h + 2 * pad);
      artifact(ctx, W, H, 22, SURF);
      const box = layer(ctx, html, tin, fold, { din: 0.06 });
      box.style.left = C[0] - W / 2 + pad + 'px'; box.style.top = C[1] - H / 2 + pad + 'px';
      // Each group lands as one beat: its label, then its chips in a quick ripple.
      const groups = [...box.querySelectorAll('.zi-ln-g')].map(g => ({ k: g.querySelector('.zi-ln-k'), chips: [...g.querySelectorAll('.zi-ln-c')] }));
      const gT = i => S + 0.3 + i * 0.36, focusT = gT(groups.length - 1) + 0.42;
      const fc = box.querySelector('.zi-ln-c--focus'), BG = hex('#2e2e33');
      const rise = (el, v) => { fx(el, v, 6); el.style.translate = `0 ${((1 - v) * 8).toFixed(2)}px`; };
      TL.updates.push(t => {
        if (t < S - 0.1 || t > fold + 0.3) return;
        groups.forEach((g, i) => {
          rise(g.k, smooth((t - gT(i)) / 0.24));
          g.chips.forEach((c, j) => rise(c, smooth((t - gT(i) - 0.05 - j * 0.035) / 0.24)));
        });
        if (!fc) return;
        const f = smooth((t - focusT) / 0.14);
        fc.style.color = rgb([lerp(242, 255, f), lerp(242, 255, f), lerp(242, 255, f)]);
        fc.style.background = rgb(BG.map((a, i) => lerp(a, ACC[i], f)));
        fc.style.transform = `scale(${(1 + 0.07 * Math.sin(Math.PI * clamp((t - focusT) / 0.32))).toFixed(4)})`;
      });
      TL.cues.push([S, 'bloom', 0.6], ...groups.map((_, i) => [gT(i) + 0.04, 'tick', 0.6 + 0.1 * i]), [focusT, 'chime', 0.9], [fold, 'pop', 0.6]);
      return { swap: fold + SWAP, leave: fold, num: focusT + 0.08 };
    },
  };

  /* ---------- HUD ---------- */
  function buildHud() {
    const line = Q('.zi__line');
    line.querySelectorAll('.zi__tick').forEach(n => n.remove());
    TL.years.forEach((y, i) => add(line, `<div class="zi__tick" style="left:${(i / (TL.years.length - 1)) * 100}%"><i></i><span>${esc(y)}</span></div>`));
    const show = { caption: false, timeline: false, skipText: false, ...data.hud };
    Q('.zi__cap').hidden = !show.caption;
    Q('.zi__line').hidden = !show.timeline;
    Q('.zi__skiptext').hidden = !show.skipText;
    Q('.zi__skiptext').textContent = L(matchMedia('(hover: none)').matches ? data.ui.skipTouch : data.ui.skip);
    Q('.zi__esc').textContent = L(TOUCH ? data.ui.skipTouch : data.ui.esc);
    Q('.zi__soundtext').textContent = L(data.ui.sound);
    soundBtn.setAttribute('aria-label', L(data.ui.sound));
  }

  /* ---------- cursor ---------- */
  function camAt(t) {
    const c = TL.cam, s = Math.exp(c.ls.at(t));
    let x = c.x.at(t), y = c.y.at(t), sc = s;
    const u = land(t - TL.land);
    if (u > 0) {
      // Land in screen space: the graphic's centre travels in a straight line on screen
      // while its scale eases in log space, so no tile swings out past the viewport.
      const g = M.graphic, sf = g.w / 800;
      const ax = M.vw / 2 + (400 - x) * s, ay = M.vh / 2 + (300 - y) * s;   // graphic centre now
      const bx = g.x + g.w / 2, by = g.y + g.h / 2;                         // graphic centre on the page
      sc = Math.exp(lerp(Math.log(s), Math.log(sf), u));
      x = 400 - (lerp(ax, bx, u) - M.vw / 2) / sc; y = 300 - (lerp(ay, by, u) - M.vh / 2) / sc;
    }
    return { x, y, s: sc };
  }
  const toScreen = (p, cam) => p[0] === 's' ? [p[1] * M.vw, p[2] * M.vh] : [M.vw / 2 + (p[1] - cam.x) * cam.s, M.vh / 2 + (p[2] - cam.y) * cam.s];
  function cursorAt(t, cam) {
    const segs = TL.cursor;
    let k = -1; for (let i = 0; i < segs.length; i++) if (segs[i].t0 <= t) k = i;
    const home = M.portrait ? ['s', 0.5, 1.1] : ['s', 0.3, 1.1];
    if (k < 0) return toScreen(home, cam);
    const seg = segs[k], A = k > 0 ? toScreen(segs[k - 1].to, cam) : toScreen(home, cam), B = toScreen(seg.to, cam);
    if (t >= seg.t1) return B;
    const u = moveEase((t - seg.t0) / (seg.t1 - seg.t0)), dx = B[0] - A[0], dy = B[1] - A[1], arc = (seg.arc ?? 0.08) * Math.sin(Math.PI * u);
    return [A[0] + dx * u - dy * arc, A[1] + dy * u + dx * arc];
  }
  const pressAt = t => clamp(TL.press.reduce((v, [a, b]) => v + step(t - a, SP.press) - step(t - b, SP.fast), 0));

  /* ---------- seek(t): the whole frame from time alone ---------- */
  function seek(t) {
    const F = TL.F, P = BEAT;
    const cam = camAt(t);
    // Stage: full viewport, landing on the hero card.
    const u = land(t - TL.land), c = M.card;
    const sx = lerp(0, c.x, u), sy = lerp(0, c.y, u), sw = lerp(M.vw, c.w, u), sh = lerp(M.vh, c.h, u);
    const st = stageEl.style;
    st.left = sx + 'px'; st.top = sy + 'px'; st.width = sw + 'px'; st.height = sh + 'px';
    st.borderRadius = lerp(0, M.radius, u) + 'px';
    st.background = rgb(STAGE.map((v, i) => lerp(v, CARD[i], smooth((t - TL.land + 0.1) / 0.4))));
    const live = t < TL.swap;
    stageEl.style.visibility = live ? 'visible' : 'hidden';
    world.style.transform = `translate(${(M.vw / 2 - cam.x * cam.s - sx).toFixed(3)}px,${(M.vh / 2 - cam.y * cam.s - sy).toFixed(3)}px) scale(${cam.s.toFixed(5)})`;

    // Dot grid, revealed outward from the first dot.
    const gs = 50 * cam.s, ox = M.vw / 2 - cam.x * cam.s - sx, oy = M.vh / 2 - cam.y * cam.s - sy;
    dots.style.backgroundSize = `${gs}px ${gs}px`;
    dots.style.backgroundPosition = `${ox - gs / 2}px ${oy - gs / 2}px`;
    const rv = Math.max(0, (t - 0.02) * 1400) * cam.s / 1.4;
    const [dx, dy] = [ox + TL.dot[0] * cam.s, oy + TL.dot[1] * cam.s];
    const mask = rv > Math.hypot(M.vw, M.vh) * 1.6 ? 'none' : `radial-gradient(circle at ${dx}px ${dy}px, #000 ${rv}px, transparent ${rv + 160}px)`;
    dots.style.webkitMaskImage = dots.style.maskImage = mask;
    dots.style.opacity = (1 - smooth((t - (F + 0.7)) / 0.35)).toFixed(3);

    // The claim's visibility: tiles behind it recede so the type stays clean.
    const clv = win(t, 0, TL.F + (TL.fly ? 0.02 : 0.3), { din: 0, dout: 0.2 }), CB = TL.claimBox;
    claimEl.style.top = TL.claimY.at(t).toFixed(2) + 'px';
    // Tiles: bloom as circles, fuse into the graphic in the finale.
    const cards = [];
    TL.actors.forEach(A => { const v = A.vis.find(([a, b]) => t >= a && t < b); if (v) cards.push({ key: v[2], x: A.x.at(t), y: A.y.at(t), w: Math.max(0, A.w.at(t)), h: Math.max(0, A.h.at(t)) }); });
    for (const [key, tl] of tiles) {
      const info = TL.tiles.get(key);
      let r = 0, iv = 0;
      if (info) {
        r = info.bloom ? 100 * Math.min(1.02, step(t - info.appear, SP.bloom)) : (t >= info.appear - 0.02 ? 100 : 0);
        iv = info.iconBlur ? win(t, info.appear, null, { din: 0.06 }) : (t >= info.appear - 0.02 ? 1 : 0);
      }
      r += 42 * step(t - TL.fuse, SP.fuse);
      tl.clip.setAttribute('r', Math.max(0, r).toFixed(2));
      // An earned tile shows itself, then rests quietly so the next beat has the stage.
      const rest = info && !info.bloom ? smooth((t - info.appear - 0.3) / 0.3) * (1 - smooth((t - (TL.F + 0.25)) / 0.35)) : 0;
      let under = 0;
      for (const c of cards) {
        if (c.key === key) continue;
        const dx = Math.max(0, Math.abs(tl.cx - c.x) - c.w / 2), dy = Math.max(0, Math.abs(tl.cy - c.y) - c.h / 2);
        under = Math.max(under, 1 - smooth((Math.hypot(dx, dy) - 70) / 90));
      }
      const rs = 100 * cam.s, sx = M.vw / 2 + (tl.cx - cam.x) * cam.s, sy = M.vh / 2 + (tl.cy - cam.y) * cam.s;
      const m = 24;   // start receding a little before the tile touches the edge
      const cut = Math.max(0, sx + rs + m - M.vw, rs + m - sx, sy + rs + m - M.vh, rs + m - sy) / (2 * rs);
      const edge = smooth(cut / 0.08) * (1 - smooth((t - TL.F) / 0.3));
      const nx = Math.max(0, CB.x0 - sx, sx - CB.x1), ny = Math.max(0, CB.y0 - sy, sy - CB.y1);
      const near = clv * (1 - smooth((Math.hypot(nx, ny) - rs * 0.7) / 70));
      const dim = 1 - (1 - 0.92 * rest) * (1 - 0.9 * under) * (1 - 0.88 * edge) * (1 - 0.92 * near);
      tl.veil.setAttribute('opacity', dim.toFixed(3));
      tl.veil.setAttribute('r', dim > 0.001 && r > 0 ? (Math.min(r, 100) + 1.5).toFixed(2) : 0);
      tl.iconEl.style.opacity = iv.toFixed(3);
      tl.iconEl.style.filter = iv < 0.98 && iv > 0.01 ? `blur(${((1 - iv) * 6).toFixed(2)}px)` : 'none';
    }
    for (const { st: s, t: ts } of TL.stars) {
      const k = step(t - ts, SP.fuse);
      s.el.setAttribute('transform', `translate(${s.vx} ${s.vy}) scale(${Math.max(0, k).toFixed(4)}) translate(${-s.vx} ${-s.vy})`);
    }

    // Actors (the shape that plays each chapter).
    TL.actors.forEach((A, i) => {
      const el = actors[i].el, vis = A.vis.some(([a, b]) => t >= a && t < b);
      el.style.display = vis ? 'block' : 'none';
      let w = Math.max(0, A.w.at(t)), h = Math.max(0, A.h.at(t)), r = A.r.at(t);
      const x = A.x.at(t), y = A.y.at(t);
      if (TL.dsDrag?.actor === i && t < TL.dsDrag.rel + 1.4) r = dsRadius(t, r);
      const L0 = x - w / 2, T0 = y - h / 2;
      Object.assign(el.style, { left: L0 + 'px', top: T0 + 'px', width: w + 'px', height: h + 'px', borderRadius: Math.min(r, w / 2, h / 2) + 'px', background: rgb(A.col.at(t)) });
      const bright = A.col.at(t).reduce((a, b) => a + b, 0) / 765;
      const edged = A.edge.some(([a, b]) => t >= a && t < b + 0.04);
      el.style.boxShadow = edged ? 'inset 0 0 0 1px #2e2e32' : bright > 0.6 ? `0 18px 48px -18px rgba(0,0,0,${(0.55 * bright).toFixed(3)})` : 'none';
      actors[i].inner.style.left = -L0 + 'px'; actors[i].inner.style.top = -T0 + 'px';
    });
    for (const ly of TL.layers) {
      const v = win(t, ly.tin, ly.tout, ly.o);
      fx(ly.el, v, ly.o.blur ?? 8);
    }
    for (const f of TL.updates) f(t);

    // Design-system chrome: Figma-like selection around the card.
    const selv = TL.selWin ? win(t, TL.selWin[0], TL.selWin[1], { din: 0.02, dout: 0.08 }) : 0;
    fx(selEl, selv, 3);
    if (selv > 0) {
      const A = TL.actors[TL.dsDrag.actor], w = A.w.at(t), h = A.h.at(t), x0 = A.x.at(t) - w / 2, y0 = A.y.at(t) - h / 2, rr = Math.min(dsRadius(t, A.r.at(t)), w / 2, h / 2);
      const ol = selEl.querySelector('.zi__selol').style;
      Object.assign(ol, { left: x0 - 0.75 + 'px', top: y0 - 0.75 + 'px', width: w + 1.5 + 'px', height: h + 1.5 + 'px', borderRadius: rr + 0.75 + 'px' });
      [[x0, y0], [x0 + w, y0], [x0, y0 + h], [x0 + w, y0 + h]].forEach(([x, y], k) => { const s = selEl.querySelectorAll('.zi__selh')[k].style; s.left = x + 'px'; s.top = y + 'px'; });
      const dd = 12 + 1.2 * rr, rh = selEl.querySelector('.zi__selr').style; rh.left = x0 + w - dd + 'px'; rh.top = y0 + dd + 'px';
      const nm = selEl.querySelector('.zi__selname').style; nm.left = x0 + 'px'; nm.top = y0 - 20 + 'px';
      const bd = selEl.querySelector('.zi__selbadge'); bd.style.left = x0 + w / 2 + 'px'; bd.style.top = y0 + h + 10 + 'px';
      bd.textContent = `${Math.round(w)} × ${Math.round(h)}`;
    }

    // HUD and cursor live in screen space.
    const hv = win(t, 0.3, F + 0.72, { din: 0.1, dout: 0.22 });
    fx(hud, hv, 4); fx(skipEl, win(t, 0.6, F + 0.72, { dout: 0.22 }), 4);
    soundBtn.style.opacity = hv.toFixed(3); soundBtn.style.visibility = hv < 0.01 ? 'hidden' : 'visible';
    capYear(t); capText(t);
    // The claim rolls between beats and leaves before the landing; a counted number ticks up.
    clHead(t); clNum(t); clSub(t);
    fx(clRows[0], clv, 6); fx(clRows[2], clv, 6);
    if (!TL.fly) fx(clRows[1], clv, 6);
    else clRows[1].style.visibility = t < TL.fly.t0 ? 'visible' : 'hidden';
    flyTo(t);
    if (TL.count) {
      const v = String(Math.round(lerp(TL.count.from, TL.count.to, sweepEase(clamp((t - TL.count.t) / 0.5)))));
      claimEl.querySelectorAll('.zi-cl-num i[data-c]').forEach(i => { if (i.textContent !== v) i.textContent = v; });
    }
    let p = 0; const S = TL.starts;
    for (let i = 0; i < S.length - 1; i++) if (t >= S[i]) p = i + clamp((t - S[i]) / (S[i + 1] - S[i]));
    if (t >= S[S.length - 1]) p = S.length - 1;
    const pct = p / (S.length - 1) * 100;
    hudFill.style.width = pct + '%'; hudHead.style.left = pct + '%';
    Q('.zi__line').querySelectorAll('.zi__tick').forEach((n, i) => n.classList.toggle('is-on', p >= i - 0.001));
    const bars = soundBtn.querySelectorAll('i'), beatEnv = Math.exp(-((t % BEAT) / 0.14));
    bars.forEach((b, i) => { b.style.height = (soundOn ? 3 + 9 * beatEnv * (0.55 + 0.45 * Math.abs(Math.sin(t * 7.3 + i * 1.9))) : 3) + 'px'; });

    const cs = cursorAt(t, cam), cv = TL.cursorVis.reduce((v, [a, b]) => Math.max(v, clamp((t - a) / 0.2) * (1 - clamp((t - b) / 0.2))), 0);
    cursorEl.style.opacity = cv.toFixed(3);
    cursorEl.style.transform = `translate(${(cs[0] - TIP[0]).toFixed(2)}px,${(cs[1] - TIP[1]).toFixed(2)}px) scale(${(1 - (TOUCH ? 0.3 : 0.14) * pressAt(t)).toFixed(4)})`;
    TL.cam.now = cam;

    // After the swap the real hero card is on screen; bring its content in.
    heroReveal(t);
  }

  /* The hand-over: the number moves with the camera's pull-back (same spring, same start), shrinking and turning
     the line's blue; halfway it dissolves into the phrase, which shares its place and scale, so it is one object
     changing its words. The phrase then settles to the line's size with the landing. The page's own phrase stays
     transparent under it until the last frame. */
  function flyTo(t) {
    const FL = TL.fly;
    if (!FL) { flyEl.style.visibility = 'hidden'; return; }
    const on = t >= FL.t0 && t < TL.END;
    flyEl.style.visibility = on ? 'visible' : 'hidden';
    if (!on) return;
    const p = clamp(step(t - FL.t0, SP.cam));
    const ax = lerp(FL.from[0], FL.to[0], p), ay = lerp(FL.from[1], FL.to[1], p);
    const sn = Math.exp(Math.log(FL.sEnd) * p), settle = Math.exp(Math.log(FL.big) * (1 - land(t - TL.land)));
    const nv = 1 - smooth((p - 0.28) / 0.34), wv = smooth((p - 0.42) / 0.34);
    flyNum.style.transform = `translate(${(ax - FL.from[0]).toFixed(2)}px,${(ay - FL.from[1]).toFixed(2)}px) scale(${sn.toFixed(5)})`;
    flyNum.style.color = rgb(WHITE.map((c, i) => lerp(c, ACC2[i], smooth(p / 0.5))));
    flyNum.style.opacity = nv.toFixed(3);
    flyNum.style.filter = nv > 0.01 && nv < 0.99 ? `blur(${((1 - nv) * 5).toFixed(2)}px)` : 'none';
    // The phrase matches the number's size as it fades in, but never runs past the screen's edges (narrow phones).
    const k = Math.min(sn / FL.sEnd * settle, Math.max(1, 2 * Math.min(ax - 12, M.vw - 12 - ax) / FL.rect.width));
    flyWord.style.opacity = wv.toFixed(3);
    flyWord.style.transform = Math.abs(k - 1) > 5e-4 || p < 0.9995 ? `translate(${(ax - FL.to[0]).toFixed(2)}px,${(ay - FL.to[1]).toFixed(2)}px) scale(${k.toFixed(5)})` : 'none';
    flyWord.style.filter = wv > 0.01 && wv < 0.99 ? `blur(${((1 - wv) * 5).toFixed(2)}px)` : 'none';
  }

  /* Radius handle: direct manipulation while held, springs to the token on release. */
  function dsRadius(t, base) {
    const D = TL.dsDrag;
    if (!D) return base;
    const rOf = t2 => { const [x, y] = cursorWorld(t2); return clamp(((D.x1 - x) + (y - D.y0)) / 2 - 12, 0, 130) / 1.2; };
    if (t >= D.grab && t < D.rel) return (TL.rNow = rOf(t));
    if (t >= D.rel && t < D.rel + 1.4) return base + (rOf(D.rel - 1e-4) - D.rFrom) * decay(t - D.rel, SP.snap);
    return base;
  }
  function cursorWorld(t) { const cam = camAt(t), [x, y] = cursorAt(t, cam); return [cam.x + (x - M.vw / 2) / cam.s, cam.y + (y - M.vh / 2) / cam.s]; }

  function heroReveal(t) {
    const F = TL.F;
    const set = (el, v, dy = 14) => {
      if (!el) return;
      el.style.opacity = v.toFixed(3);
      el.style.filter = v < 0.99 ? `blur(${((1 - v) * 10).toFixed(2)}px)` : 'none';
      el.style.translate = `0 ${((1 - v) * dy).toFixed(2)}px`;
    };
    set(heroH1, win(t, F + 1.5, null, { din: 0 }), 18);
    set(heroLede, win(t, F + (TL.fly ? 1.52 : 1.62), null, { din: 0 }), TL.fly ? 0 : 14);
    if (TL.fly) TL.fly.span.style.opacity = t >= TL.END ? '' : '0';
    // The three credentials follow the lede, one after another, a smaller rise than the lines above them.
    if (heroCreds) heroCreds.style.opacity = t < F + 1.66 ? 0 : 1;
    heroCredItems.forEach((el, i) => set(el, win(t, F + 1.66 + i * 0.07, null, { din: 0 }), 10));
    // The first dot comes back as the Resume button.
    const bv = t < F + 1.7 ? 0 : 1;
    heroBtnWrap.style.opacity = bv;
    if (bv) {
      const b = M.btn, g = step(t - (F + 1.72), SP.shape), pop = step(t - (F + 1.7), SP.pop);
      const dw = 14 * pop, cx = 20 + 7;
      const iw = lerp(dw, b.w, g), ih = lerp(dw, b.h, g), left = lerp(cx - dw / 2, 0, g), top = (b.h - ih) / 2;
      heroBtn.style.clipPath = g > 0.999 && pop > 0.999 ? 'none' : `inset(${top.toFixed(2)}px ${(b.w - left - iw).toFixed(2)}px ${top.toFixed(2)}px ${left.toFixed(2)}px round ${lerp(dw / 2, 12, g).toFixed(2)}px)`;
      heroBtn.style.background = rgb(WHITE.map((c, i) => lerp(c, ACC[i], smooth((t - (F + 1.74)) / 0.18))));
      const label = heroBtn.querySelector('.roll');
      if (label) { const lv = win(t, F + 1.8, null, { din: 0 }); label.style.opacity = lv; label.style.filter = lv < 0.99 ? `blur(${((1 - lv) * 6).toFixed(2)}px)` : 'none'; }
    }
  }
  function clearHero() {
    for (const el of [heroH1, heroLede, heroCreds, ...heroCredItems, heroBtnWrap, heroBtn, heroBtn.querySelector('.roll'), TL?.fly?.span]) {
      if (!el) continue;
      for (const p of ['opacity', 'filter', 'translate', 'clipPath', 'background']) el.style[p] = '';
    }
  }

  /* ---------- driver ---------- */
  let playing = false, raf = 0, t = 0, rate = 1, warping = false, last = 0, soundOn = false, logosIn = false;
  const HOLD = BEAT - 0.08;   // just before the first badge shows its logo
  const audio = { ctx: null, buf: null, src: null, loading: null };

  async function startAudio() {
    try {
      audio.ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      await audio.ctx.resume();
      audio.loading ||= fetch('assets/audio/intro.mp3?v=edba57d139').then(r => r.arrayBuffer()).then(b => audio.ctx.decodeAudioData(b));
      audio.buf = await audio.loading;
      if (!soundOn || !playing) return;
      audio.src = audio.ctx.createBufferSource();
      audio.src.buffer = audio.buf; audio.src.connect(audio.ctx.destination);
      audio.src.playbackRate.value = rate;
      audio.src.start(0, Math.min(t, audio.buf.duration - 0.05));
    } catch { soundOn = false; soundBtn.setAttribute('aria-pressed', 'false'); }
  }
  function stopAudio() { try { audio.src?.stop(); } catch {} audio.src = null; }
  soundBtn.addEventListener('click', e => {
    e.stopPropagation();
    soundOn = !soundOn;
    soundBtn.setAttribute('aria-pressed', String(soundOn));
    soundBtn.classList.toggle('is-on', soundOn);
    if (soundOn) startAudio(); else stopAudio();
  });
  ['pointerdown', 'touchstart'].forEach(ev => soundBtn.addEventListener(ev, e => e.stopPropagation(), { passive: true }));

  // Skipping warps time: accelerate through the remaining tiles, land at a calm pace.
  function warp() { if (playing && !warping && t < TL.END - 0.3) warping = true; }
  function enterNow() {
    if (!playing) return;
    playing = false; cancelAnimationFrame(raf);
    overlay.classList.add('zi--leave');
    t = TL.END; seek(TL.END);
    setTimeout(finish, 320);
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (warping) {
      const target = t < TL.F - 0.1 ? 9 : 1.6;
      rate += (target - rate) * (1 - Math.exp(-dt / 0.07));
      if (audio.src) audio.src.playbackRate.value = rate;
    }
    t += dt * rate;
    if (!logosIn) t = Math.min(t, HOLD);
    seek(Math.min(t, TL.END));
    if (t >= TL.END) return finish();
    raf = requestAnimationFrame(frame);
  }
  const onKey = e => {
    if (!playing) return;
    if (e.key === 'Escape') { e.preventDefault(); enterNow(); return; }
    if (e.target === soundBtn && (e.key === 'Enter' || e.key === ' ')) return;
    e.preventDefault(); warp();
  };
  const onWheel = e => { if (playing) { e.preventDefault(); warp(); } };
  const onDown = () => { if (warping) enterNow(); else warp(); };
  const onResize = () => { if (playing) { build(); } };
  function finish() {
    playing = false; cancelAnimationFrame(raf);
    overlay.remove(); clearHero();
    root.classList.remove('intro-play', 'intro-live');
    removeEventListener('keydown', onKey, true); removeEventListener('wheel', onWheel, { capture: true });
    removeEventListener('touchmove', onWheel, { capture: true }); overlay.removeEventListener('pointerdown', onDown);
    removeEventListener('resize', onResize);
    if ('scrollRestoration' in history) history.scrollRestoration = 'auto';
    document.dispatchEvent(new CustomEvent('zijiez:introdone'));
  }

  async function start() {
    window.__zijiezIntroStarted = true;
    document.body.appendChild(overlay);
    overlay.classList.remove('zi--leave');
    if (!tiles.size) await loadTiles();
    const srcs = data.chapters.flatMap(c => [...(c.copy?.logos ?? []).map(l => l.src), c.copy?.mark]).filter(Boolean);
    const logos = Promise.all(srcs.map(src => { const im = new Image(); im.src = src; return im.decode().catch(() => {}); }));
    logosIn = false;
    Promise.race([logos, new Promise(r => setTimeout(r, 2500))]).then(() => { logosIn = true; });
    if (SEEK) await logos;
    // The hero card's size depends on its type: measure once the fonts are in.
    await Promise.race([document.fonts?.ready, new Promise(r => setTimeout(r, 1200))]);
    scrollTo(0, 0);
    build();
    t = 0; rate = 1; warping = false;
    seek(0);
    root.classList.add('intro-live', 'intro-play');
    if (SEEK) return;
    playing = true;
    addEventListener('keydown', onKey, true);
    addEventListener('wheel', onWheel, { passive: false, capture: true });
    addEventListener('touchmove', onWheel, { passive: false, capture: true });
    overlay.addEventListener('pointerdown', onDown);
    addEventListener('resize', onResize);
    if (soundOn) startAudio();
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  // Frame-exact access for rendering and review: ?intro=seek&t=3.5
  window.ZijiezIntroEngine = {
    seek: x => seek(x), get end() { return TL?.END; }, get cues() { return TL?.cues; }, get beats() { return TL && { F: TL.F, starts: TL.starts }; },
    ready: null,
  };

  // The logo replays the intro on the home page (the hand-written nav's .nav__brand, or the shared SiteBar's Z.).
  document.querySelector('.nav__brand, .z-sitebar__mark')?.addEventListener('click', e => {
    if (playing || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();
    start();
  });

  if (root.classList.contains('intro-play')) {
    window.ZijiezIntroEngine.ready = start().then(() => {
      if (SEEK && params.has('t')) seek(parseFloat(params.get('t')));
    }).catch(() => { root.classList.remove('intro-play', 'intro-live'); overlay.remove(); clearHero(); });
  }
})();
