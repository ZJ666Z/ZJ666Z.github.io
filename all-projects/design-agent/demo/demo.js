/* Design Agent in the browser (the case study's demo). Right: the plugin itself (vendor/plugin.html, its browser
   preview: the real interface, agent loop, tools, write executor and checks, on a stand-in canvas). Left: that canvas,
   drawn live from the preview's own FakeCanvas (window.__canvas) as a Figma-like board: frames where they sit on the
   canvas, pan and zoom, click to select, drag to move or reorder, double-click a text to edit it. Every change goes
   through the canvas's own API, so the plugin reads it back as it would read a designer's work in Figma, and the
   selection on the board is the selection the plugin works on.

   Two ways to run it:
   - the tour (default): four steps on scripted model replies (replies.js). The reader edits one word as a designer
     would and watches the next runs learn it.
   - live: the reader saves an API key of their own in the plugin's Settings. The key stays in the preview's in-memory
     store and goes only to the provider the reader picked; nothing writes it anywhere, and reloading or "End" drops
     it. The demo itself only notes that a key exists. The guide steps aside and the plugin runs on a real model.

   ?mode=hero  the first act on a loop, nothing to click.
   ?beats      the page lays out the four steps under the demo; the demo hides its own and reports each step.
   ?lang=en|zh the language; inside the portfolio it follows the page's own switch. */
import { installReplies } from './replies.js';

const params = new URLSearchParams(location.search);
const MODE = params.get('mode') === 'hero' ? 'hero' : 'play';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.dataset.mode = MODE;
// Inside the case study the page says what is real and what is not, under the demo.
const EMBEDDED = window.parent !== window;
if (EMBEDDED) document.documentElement.dataset.embedded = '1';
// ?beats: the page shows the four steps itself, under the demo, and lights the one the demo is on (`design-agent:step`).
if (params.has('beats')) document.documentElement.dataset.beats = '1';
const PAGE_ORIGIN = /^https?:$/.test(location.protocol) ? location.origin : '*';

/* ---------- Language: the page's, followed live ---------- */
const parentRoot = (() => { try { return EMBEDDED ? window.parent.document.documentElement : null; } catch { return null; } })();
const pageLang = () => (parentRoot?.dataset.locale ?? params.get('lang') ?? (navigator.language.startsWith('zh') ? 'zh' : 'en')) === 'zh' ? 'zh' : 'en';
let lang = pageLang();

const COPY = {
  /** Which model is answering: on the canvas bar, wherever the demo runs. */
  mode: {
    demo: { zh: '演示 · 回复是写好的', en: 'Demo · scripted replies' },
    live: { zh: '真模型 · 你的 key', en: 'Live · your key' },
  },
  note: { zh: '界面、Agent 循环、写入和检查都是插件本身，画布是浏览器里的替身。', en: 'The interface, the agent loop, the writes and the checks are the plugin itself. The canvas is a stand-in that runs in the browser.' },
  legend: [
    ['write', { zh: 'Agent 写入', en: 'Agent' }],
    ['issue', { zh: '问题', en: 'Problem' }],
    ['fixed', { zh: '已修好', en: 'Fixed' }],
    ['designer', { zh: '你的修改', en: 'You' }],
  ],
  badges: { src: 'EN', ja: 'JA', ar: 'AR' },
  issues: { zh: n => `${n} 处溢出`, en: n => `${n} overflow${n > 1 ? 's' : ''}` },
  tags: { write: { zh: 'Design Agent', en: 'Design Agent' }, issue: { zh: '溢出', en: 'Overflow' }, fixed: { zh: '✓ 已修好', en: '✓ Fixed' }, designer: { zh: '你改的', en: 'Your edit' }, lesson: { zh: '按你的经验', en: 'Your lesson' }, target: { zh: '双击这里，改成 MasterCard', en: 'Double-click, change to MasterCard' } },
  restart: { zh: '重来', en: 'Start over' },
  working: { zh: 'Agent 正在工作…', en: 'The agent is working…' },
  confirmHint: { zh: '在插件的经验库里，点亮起的「确认」', en: 'In the plugin’s experience library, press the highlighted Confirm' },
  done: { zh: '一次修改，下次照做。没有重新训练模型：靠的是经验库和代码检查。', en: 'One edit, used from then on. No model was retrained: an experience library and code checks did it.' },
  finished: { zh: '完成', en: 'Done' },
  liveButton: { zh: '用我的 API key', en: 'Use my API key' },
  intro: {
    title: { zh: '真模型，还是演示', en: 'Real model, or demo' },
    body: { zh: '填你自己的 API key，跑的就是真模型：它自己规划、调工具、改画布。key 只在这个页面的内存里，刷新就没了。不填也能走完这四步，只是模型回复是提前写好的。', en: 'With your own API key, a real model runs it: planning, calling tools, editing the canvas. The key sits in this page’s memory and is gone when you reload. Without one you can still walk the four steps — the model’s replies are just written ahead of time.' },
    demo: { zh: '看演示', en: 'Watch the demo' },
  },
  setup: {
    title: { zh: '填你的 API key', en: 'Your API key' },
    body: { zh: '在右边插件的「设置」里粘贴 key，按保存。请求从你的浏览器直接发给服务商，按你的 key 计费。', en: 'Paste it into the plugin’s Settings on the right and press Save. Requests go from your browser straight to the provider, billed to your key.' },
    back: { zh: '不填，看演示', en: 'Skip it, watch the demo' },
  },
  liveRun: {
    title: { zh: '真模型在跑', en: 'Your model is running it' },
    body: { zh: '在画布上选图层、拖动、双击改字，然后在插件里派任务。', en: 'Select layers on the canvas, drag them, double-click to edit, then give the plugin a task.' },
    end: { zh: '结束，清掉 key', en: 'Stop and clear the key' },
  },
  keyNote: { zh: 'key 只在这个页面的内存里，刷新就没了。', en: 'Kept in this page’s memory; gone when you reload.' },
  keyPlaceholder: { zh: '粘贴 key', en: 'Paste your key' },
  hint: {
    zh: ['点击选中', '拖动移动', '双击文字编辑', '⌘/Ctrl + 滚轮缩放', '空格 + 拖动平移'],
    en: ['Click to select', 'drag to move', 'double-click text to edit', '⌘/Ctrl + scroll to zoom', 'Space + drag to pan'],
  },
  zoom: { fit: { zh: '适应', en: 'Fit' }, in: { zh: '放大', en: 'Zoom in' }, out: { zh: '缩小', en: 'Zoom out' } },
};
const GOAL = {
  zh: '把这个绑卡页做成日语和阿拉伯语版本，沿用项目术语，检查漏译和排版问题，把需要我判断的地方列出来。',
  en: 'Make Japanese and Arabic versions of this add-card screen. Use the project glossary, check for missing translations and layout problems, and list what needs my call.',
};
const STEPS = [
  {
    title: { zh: '交给 Agent', en: 'Hand it over' },
    body: { zh: '把 TikTok Shop 的绑卡页做成日语和阿拉伯语。看画布：副本落在原稿旁边，虚线框是检查出的问题，✓ 是 Agent 自己修好的。', en: 'Japanese and Arabic versions of TikTok Shop’s add-card screen. Watch the canvas: the copies land beside the original, a dashed box is what the checks find, ✓ is what the agent fixes itself.' },
    action: { zh: '运行任务', en: 'Run the task' },
  },
  {
    title: { zh: '像设计师一样改一个词', en: 'Edit a word, as a designer would' },
    body: { zh: '日语副本把安全说明里的 MasterCard 音译成了「マスターカード」，品牌名应按官方写法保留英文。双击画布上那一行，把选中的词改成 MasterCard，按回车。', en: 'In the security note, the Japanese copy transliterates MasterCard as 「マスターカード」; brand names keep their official spelling. Double-click that line on the canvas, type MasterCard over the selected word and press Enter.' },
    action: { zh: '替我改', en: 'Edit it for me' },
  },
  {
    title: { zh: '它发现了你的修改', en: 'It notices your edit' },
    body: { zh: '再运行一次。开始前，Agent 读回自己写过的图层，发现你的修改，整理成一条候选经验，等你确认。', en: 'Run it again. Before it starts, the agent reads back the layers it wrote, finds your edit and turns it into a candidate lesson for you to confirm.' },
    action: { zh: '再运行一次', en: 'Run again' },
    confirm: { zh: '替我确认', en: 'Confirm it for me' },
  },
  {
    title: { zh: '下次照做', en: 'Your way, next time' },
    body: { zh: '第三次运行：日语直接保留 MasterCard，写入后由代码检查，报告里列出用到的经验。', en: 'A third run: the Japanese keeps MasterCard as written, checked by code after writing, and the report lists the lesson it used.' },
    action: { zh: '第三次运行', en: 'Run a third time' },
  },
];
const t = copy => copy[lang];

/* ---------- Layout ---------- */
/* The designer's correction in step 2: the agent transliterated a brand name; the designer puts the brand's own
   spelling back. A word changed inside a longer line is a wording swap the plugin's code turns into a lesson. */
const EDIT = { avoid: 'マスターカード', prefer: 'MasterCard' };
const isTarget = node => node.type === 'TEXT' && node.name === 'Security note';
/** The copies the task makes, and the slot each takes beside the source in the tour (0 is the source). */
const LOCALES = [{ key: 'ja', suffix: ' — ja', slot: 1 }, { key: 'ar', suffix: ' — ar', slot: 2 }];
const FRAME_W = 375, FRAME_H = 812;
/** Canvas px between the tour's frames; older copies go further down, out of the resting view. */
const GAP = 100, ROW_GAP = 360;
const PAGE = { id: '0:1', name: 'Payments' };
/** What the tour runs on: the preview's scripted model behind its stand-in key (replies.js answers it). The model ids
    are the plugin's own defaults, so its Settings shows what a designer would start from. */
const SCRIPTED = {
  keys: { anthropic: 'demo' },
  model: { provider: 'anthropic', model: 'claude-opus-5-5', fastModel: 'claude-haiku-5-5', vision: false },
};
const STORE = { model: 'design_agent.model.v1', keys: 'design_agent.keys.v1' };

const $ = (selector, root = document) => root.querySelector(selector);
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const app = $('#app');
const plugin = $('#plugin');
const board = $('.da-board');
/** The one screen on the canvas (furnishScreen builds it). */
const SCREEN = 'Add credit card';
const state = {
  step: 0, busy: false, confirming: false,
  /** setup: the reader is entering a key; live: a key of theirs is saved. keyFor holds booleans only. */
  intro: MODE === 'play', setup: false, live: false, provider: SCRIPTED.model.provider, keyFor: {},
  designer: new Set(), issues: new Set(), fixed: new Map(), texts: new Map(),
  /** The last look at the canvas: its top-level frames, every node by id, and each frame's part in the task. */
  frames: [], all: new Map(), roles: new Map(),
  /** Per locale, the copies the tour last put in place beside the source. */
  arranged: {},
  selection: [], hover: null, target: null, editing: null, gesture: null,
};

/* ---------- The plugin: its window, its canvas, and driving its interface ---------- */
const pwin = () => plugin.contentWindow;
const pdoc = () => plugin.contentDocument;
const canvas = () => pwin()?.__canvas;

/* The plugin's interface talks to its sandbox through `parent`, as it does in Figma (src/ui/canvas.ts). Standalone,
   the preview is its own parent; here its parent is this page, which plays Figma's part: it answers what the board
   owns (the selection, and focus, which selects and zooms to layers) and passes everything else back to the plugin's
   window, where the preview's sandbox listens. */
window.addEventListener('message', event => {
  if (event.source !== plugin.contentWindow || !event.data || typeof event.data !== 'object' || !('pluginMessage' in event.data)) return;
  const message = event.data.pluginMessage;
  if (message && message.rpc === 1 && message.kind === 'request') {
    if (message.method === 'getSelection') return reply(message.id, selectionSummary());
    if (message.method === 'focus') return reply(message.id, { found: focusOn(message.params?.ids ?? []) });
    if (message.method === 'storageSet') noteSettings(message.params);
  }
  plugin.contentWindow.postMessage(event.data, '*');
});
const reply = (id, result) => pwin()?.postMessage({ pluginMessage: { rpc: 1, kind: 'response', id, ok: true, result } }, '*');
let requestSeq = 0;
/** A request of the demo's own to the preview's sandbox; its answer goes to the plugin's window, which ignores it. */
const request = (method, params) => pwin()?.postMessage({ pluginMessage: { rpc: 1, kind: 'request', id: `da-${(requestSeq += 1)}`, method, params } }, '*');

async function waitFor(test, timeout = 30000, every = 120) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = test();
    if (value) return value;
    if (Date.now() > until) throw new Error('Timed out waiting for the plugin.');
    await sleep(every);
  }
}

function pluginLang() {
  const toggle = $('.lang-toggle', pdoc());
  return toggle && /EN/.test(toggle.textContent) ? 'zh' : 'en';
}

function syncPluginLang() {
  const toggle = $('.lang-toggle', pdoc());
  if (toggle && pluginLang() !== lang) toggle.click();
}

/** A fresh plugin: a new document, so a new fake canvas, an empty experience library and no key. */
function loadPlugin() {
  return new Promise(resolve => {
    plugin.addEventListener('load', resolve, { once: true });
    plugin.src = `plugin.html?run=${Date.now()}`;
  });
}

/* The plugin keeps its chat at the bottom with scrollIntoView, which scrolls every scrollable ancestor up to the top
   window: the case study's page jumped on each run. Here it scrolls the plugin's own nearest scroll box, and nothing
   outside it. */
function containScroll(win) {
  const proto = win.Element.prototype;
  if (proto.daContained) return;
  const scrollBox = node => {
    for (let parent = node.parentElement; parent; parent = parent.parentElement) {
      const { overflowY } = win.getComputedStyle(parent);
      if (/(auto|scroll)/.test(overflowY) && parent.scrollHeight > parent.clientHeight) return parent;
    }
    return win.document.scrollingElement;
  };
  proto.scrollIntoView = function scrollInside(arg) {
    const block = arg === false ? 'end' : (arg && typeof arg === 'object' && arg.block) || 'start';
    const box = scrollBox(this);
    if (!box) return;
    const rect = this.getBoundingClientRect();
    const view = box === win.document.scrollingElement ? { top: 0, bottom: win.innerHeight, height: win.innerHeight } : box.getBoundingClientRect();
    const delta = block === 'end' ? rect.bottom - view.bottom : block === 'center' ? rect.top + rect.height / 2 - (view.top + view.height / 2) : block === 'nearest' ? (rect.top < view.top ? rect.top - view.top : rect.bottom > view.bottom ? rect.bottom - view.bottom : 0) : rect.top - view.top;
    box.scrollTop += delta;
  };
  proto.daContained = true;
}

/* The plugin's report writes a lesson in its prompt format, in English whatever the interface language ("When …: … —
   because …", lessonText in the plugin). In Chinese the demo shows it as the plugin's own lesson cards do. */
const LESSON_EN = /^When (.+?): (.+?)(?: \u2014 because (.+?))?(?: \(except (.+)\))?$/;
function localizeLessons(doc) {
  const fix = () => {
    if (lang !== 'zh') return;
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const match = LESSON_EN.exec(node.data.trim());
      if (!match) continue;
      const [, when, act, because, except] = match;
      node.data = `${when}：${act}。${because ? `因为${because}。` : ''}${except ? `例外：${except}。` : ''}`;
    }
  };
  new (doc.defaultView.MutationObserver)(fix).observe(doc.body, { childList: true, subtree: true, characterData: true });
  fix();
}


/* ---------- The screen ----------
   The preview opens on the plugin's evaluation file (two bare payment screens). Before the first run the demo replaces
   them with one real screen: TikTok Shop's "Add credit card" page, as shipped (the same page the case study shows in
   four languages; geometry and paints from that export, assets/add-card.svg). It is built through the stand-in canvas's
   own API, in auto layout, so the agent copies, translates, checks and mirrors every layer as it would in Figma. The
   logos, the status bar and the icons are image layers cropped from the export (IMAGES). */
const IMAGES = {
  'Image/Header': [0, 0, 375, 109],
  'Image/Card brands': [24, 193, 152, 20],
  'Image/Info': [91, 423, 16, 16],
  'Image/Shield': [16, 517, 20, 20],
  'Image/Security marks': [44, 588, 176, 22],
};
const P = { title: '#222222', label: '#6F6F6F', hint: '#767980', body: '#45484F', field: '#F2F2F2', edge: '#9F9F9F' };
const image = (name, extra = {}) => ({ type: 'RECTANGLE', name, width: IMAGES[name][2], height: IMAGES[name][3], fill: 'none', ...extra });
const spacer = height => ({ type: 'RECTANGLE', name: 'Spacer', width: 10, height, fill: 'none', sizing: { horizontal: 'FILL' } });
const textSpec = (name, characters, { size = 14, weight, color = P.label, width, fill = false, align, fixedHeight } = {}) => ({
  type: 'TEXT', name, text: characters, fill: { color },
  textStyle: { fontSize: size, ...(weight ? { fontStyle: weight } : {}), ...(align ? { align } : {}) },
  ...(fixedHeight ? { width, height: fixedHeight, autoResize: 'NONE' } : width ? { width, autoResize: 'HEIGHT' } : { autoResize: 'WIDTH_AND_HEIGHT' }),
  ...(fill ? { sizing: { horizontal: 'FILL' } } : {}),
});
const row = (name, width, children, extra = {}) => ({
  type: 'FRAME', name, width, height: 20, fill: 'none',
  layout: { mode: 'HORIZONTAL', itemSpacing: 4, primaryAxisSizing: 'FIXED', counterAxisSizing: 'AUTO' },
  children, ...extra,
});
/* Widths are fixed (a text spans its box, so the Arabic mirror still right-aligns it): the stand-in canvas does not
   re-flow a filled child when its parent narrows again. Only the empty spacers fill. */
/** A form field: its label (with an info mark when it has one), then the 56px box holding the placeholder. */
const field = (name, label, hint, width, { info = false, key } = {}) => ({
  type: 'FRAME', name, width, height: 80, fill: 'none',
  layout: { mode: 'VERTICAL', itemSpacing: 7, primaryAxisSizing: 'AUTO', counterAxisSizing: 'FIXED' },
  children: [
    info
      ? row('Label row', width, [textSpec('Label', label), image('Image/Info'), spacer(16)])
      : textSpec('Label', label, { width }),
    {
      type: 'FRAME', name: 'Input', width, height: 56, fill: { color: P.field }, stroke: { color: P.edge, weight: 1 }, cornerRadius: 8,
      layout: { mode: 'HORIZONTAL', itemSpacing: 0, padding: { top: 18, right: 16, bottom: 18, left: 16 }, primaryAxisSizing: 'FIXED', counterAxisSizing: 'FIXED' },
      children: [textSpec(key ?? 'Placeholder', hint, { size: 16, color: P.hint, width: width - 32 })],
    },
  ],
});

async function furnishScreen(c) {
  if (c.daFurnished) return;
  c.daFurnished = true;
  const tops = [];
  for (const id of c.top) { const node = await c.read(id); if (node) tops.push(node); }
  const frame = tops.find(node => node.name === 'Checkout — Card');
  const other = tops.find(node => node.name === 'Payment Success');
  const icons = tops.find(node => node.name === 'Icons');
  const back = icons && (await c.subtree(icons.id)).find(node => node.name === 'Icon/Back');
  if (!frame) { c.daReady = true; return; }
  if (other) await c.remove(other.id);
  for (const node of (await c.subtree(frame.id)).slice(1)) if (node.parentId === frame.id) await c.remove(node.id);
  await c.rename(frame.id, SCREEN);
  await c.setFill(frame.id, { color: '#FAFAFA' });

  await c.createNode(frame.id, undefined, image('Image/Header', { x: 0, y: 0 }));
  await c.createNode(frame.id, undefined, {
    type: 'FRAME', name: 'Sheet', x: 0, y: 125, width: 375, height: 636, fill: { color: '#FFFFFF' }, cornerRadius: 16,
    layout: { mode: 'VERTICAL', itemSpacing: 16, padding: { top: 0, right: 16, bottom: 16, left: 16 }, primaryAxisSizing: 'FIXED', counterAxisSizing: 'FIXED' },
    children: [
      row('Title row', 343, [
        ...(back ? [{ type: 'INSTANCE', name: 'Icon/Back', component: back.id }] : []),
        textSpec('Title', 'Add credit card', { size: 20, weight: 'Semi Bold', color: P.title, width: 300, fill: true }),
      ], { height: 52, layout: { mode: 'HORIZONTAL', itemSpacing: 8, padding: { top: 14, right: 0, bottom: 14, left: 0 }, primaryAxisSizing: 'FIXED', counterAxisSizing: 'FIXED' } }),
      row('Card brands', 343, [image('Image/Card brands'), spacer(20)]),
      field('Card number', 'Card number', '1234 1234 1234 1234', 343),
      row('Expiry and code', 343, [
        field('Expiration date', 'Expiration date', 'MM/YY', 163.5),
        field('Security code', 'Security code', 'CVC/CVV', 163.5, { info: true, key: 'CVC placeholder' }),
      ], { layout: { mode: 'HORIZONTAL', itemSpacing: 16, primaryAxisSizing: 'FIXED', counterAxisSizing: 'AUTO' } }),
      field('Name on card', 'Name on card', 'Full name', 343, { info: true, key: 'Name placeholder' }),
      // A fixed-height box, as shipped: the longer Japanese does not fit it, which the checks catch.
      row('Security note', 343, [
        image('Image/Shield'),
        textSpec('Security note', 'PCI-DSS security certified and verified by MasterCard SecureCode and VISA.', { width: 315, fill: true, fixedHeight: 34 }),
      ], { layout: { mode: 'HORIZONTAL', itemSpacing: 8, primaryAxisSizing: 'FIXED', counterAxisSizing: 'AUTO' } }),
      row('Security marks', 343, [image('Image/Security marks'), spacer(22)]),
      textSpec('Autopay note', 'Autopay is now on. Future payments will be automatically charged to this payment method.', { color: P.body, width: 343 }),
    ],
  });
  await c.createNode(frame.id, undefined, {
    type: 'FRAME', name: 'Button', x: 16, y: 689, width: 343, height: 56, fill: { color: '#E2E2E2' }, cornerRadius: 8,
    layout: { mode: 'HORIZONTAL', itemSpacing: 0, padding: { top: 17, right: 16, bottom: 17, left: 16 }, primaryAxisSizing: 'FIXED', counterAxisSizing: 'FIXED' },
    children: [textSpec('Label', 'Link now', { size: 16, weight: 'Semi Bold', color: '#A3A3A3', width: 311, fill: true, align: 'CENTER' })],
  });
  await c.createNode(frame.id, undefined, { type: 'RECTANGLE', name: 'Home indicator', x: 120.5, y: 798, width: 134, height: 5, cornerRadius: 2.5, fill: { color: '#6F6F6F' } });
  c.daReady = true;
}


/** The plugin is loaded: the screen built, the tour's model set, our replies wrapped in, its language set. */
async function preparePlugin() {
  await loadPlugin();
  await waitFor(() => canvas() && $('.nav', pdoc()));
  await furnishScreen(canvas()).catch(error => console.warn('[demo] screen', error));
  useScriptedModel();
  containScroll(pwin());
  localizeLessons(pdoc());
  installReplies(pwin(), () => lang);
  // Figma's light theme, as the plugin looks on a light canvas.
  pdoc().documentElement.classList.add('figma-light');
  if (!$('#da-embed-style', pdoc())) {
    const style = pdoc().createElement('style');
    style.id = 'da-embed-style';
    // The preview's "simulate a designer's edit" box: here the board itself is edited. The language switch (the
    // plugin follows the page) and the token count are left out; the step to press is lit.
    style.textContent = [
      '.dev-designer,.lang-toggle,.composer .usage{display:none!important}',
      '.da-hint{box-shadow:0 0 0 3px rgb(75 107 243 / 40%)!important;animation:da-hint 1.2s ease-in-out infinite alternate}',
      '@keyframes da-hint{to{box-shadow:0 0 0 6px rgb(75 107 243 / 18%)}}',
    ].join('');
    pdoc().head.append(style);
  }
  watchKeyField(pdoc());
  syncPluginLang();
  await render(true);
  await selectSource();
}

const tabs = () => [...pdoc().querySelectorAll('.nav [role="tab"]')];
const settingsTab = () => tabs().find(tab => /^(设置|Settings)$/.test(tab.textContent.trim()));
const openChat = async () => { tabs()[0]?.click(); await sleep(120); };
const candidates = () => Number($('.nav .count', pdoc())?.textContent || 0);
const clearHints = () => pdoc()?.querySelectorAll('.da-hint').forEach(node => node.classList.remove('da-hint'));

function setValue(field, value) {
  const proto = Object.getPrototypeOf(field);
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(field, value);
  field.dispatchEvent(new (pwin().Event)('input', { bubbles: true }));
}

/** The tour runs on the scripted model: its stand-in key and the plugin's default models, put back before each run. */
function useScriptedModel() {
  request('storageSet', { key: STORE.model, value: SCRIPTED.model });
  request('storageSet', { key: STORE.keys, value: SCRIPTED.keys });
}

async function runTask() {
  await openChat();
  if (!state.live) useScriptedModel();
  cam.auto = true;
  await selectSource();
  const reset = $('.scope-action', pdoc());
  if (reset) { reset.click(); await sleep(200); }
  const field = await waitFor(() => $('textarea:not([disabled])', pdoc()));
  setValue(field, GOAL[lang]);
  await sleep(80);
  const send = await waitFor(() => [...pdoc().querySelectorAll('button.primary')].find(button => /^(开始|Start)$/.test(button.textContent.trim()) && !button.disabled));
  send.click();
  await waitFor(() => $('textarea[disabled]', pdoc()), 5000).catch(() => {});
  await waitFor(() => $('.card.report', pdoc()) && !$('textarea[disabled]', pdoc()), 90000);
}

async function openCandidates() {
  tabs()[1]?.click();
  await sleep(150);
  const first = await waitFor(() => $('.kb-tabs [role="tab"]', pdoc()));
  first.click();
  await sleep(120);
  const confirm = await waitFor(confirmButton, 4000).catch(() => null);
  if (confirm) { confirm.classList.add('da-hint'); confirm.scrollIntoView({ block: 'center' }); }
}

const confirmButton = () => [...pdoc().querySelectorAll('.card-actions button.primary')].find(button => /^(确认|Confirm)$/.test(button.textContent.trim()));

/* ---------- Live: the reader's own key, in the plugin's Settings ----------
   The key field is the plugin's own. Here it says where the key lives (this page's memory: the preview's store is a
   plain object that goes with the page), and it is kept out of password managers: no password field, no autofill, no
   offer to save. The tour's stand-in key is not shown in it. */
const keyField = () => [...(pdoc()?.querySelectorAll('.settings .field') ?? [])].find(field => /^API key$/i.test(field.querySelector('span')?.textContent.trim() ?? ''))?.querySelector('input') ?? null;

function guardKeyField() {
  const input = keyField();
  if (!input) return;
  if (!input.dataset.daGuarded) {
    input.dataset.daGuarded = '1';
    for (const [name, value] of [['autocomplete', 'off'], ['data-1p-ignore', ''], ['data-lpignore', 'true'], ['data-bwignore', 'true'], ['data-form-type', 'other'], ['spellcheck', 'false'], ['autocapitalize', 'off']]) input.setAttribute(name, value);
    // A text field masked by CSS: browsers and password managers offer to save only what a password field holds.
    if (CSS.supports('-webkit-text-security', 'disc')) { input.type = 'text'; input.style.setProperty('-webkit-text-security', 'disc'); }
    input.addEventListener('input', () => input.classList.remove('da-hint'));
  }
  input.placeholder = t(COPY.keyPlaceholder);
  // The panel shows the stored key; the tour's stand-in is not the reader's, so the field starts empty.
  if (input.value === SCRIPTED.keys.anthropic) input.value = '';
  const note = input.parentElement?.querySelector('small');
  if (note && note.textContent !== t(COPY.keyNote)) {
    const text = [...note.childNodes].find(node => node.nodeType === Node.TEXT_NODE);
    if (text) text.data = t(COPY.keyNote); else note.textContent = t(COPY.keyNote);
  }
}

function watchKeyField(doc) {
  new (doc.defaultView.MutationObserver)(guardKeyField).observe(doc.body, { childList: true, subtree: true });
  // The panel re-renders its own value and note (a language switch, a provider switch): put ours back.
  const timer = setInterval(() => { if (pdoc() !== doc) clearInterval(timer); else guardKeyField(); }, 300);
}

/** What the plugin's Settings saves, seen on its way to the store: the provider, and whether a key is the reader's. */
function noteSettings({ key, value } = {}) {
  if (key === STORE.model && value && typeof value === 'object' && value.provider) state.provider = value.provider;
  else if (key === STORE.keys && value && typeof value === 'object') {
    state.keyFor = Object.fromEntries(Object.entries(value).map(([provider, k]) => [provider, typeof k === 'string' && k !== '' && k !== SCRIPTED.keys.anthropic]));
  } else return;
  setTimeout(updateLive, 0);
}

function updateLive() {
  const live = Boolean(state.keyFor[state.provider]);
  if (live === state.live) return;
  if (live) void enterLive();
  else { state.live = false; state.setup = true; frameSigs.clear(); renderRail(); }
}

async function enterSetup() {
  if (state.busy) return;
  state.setup = true;
  state.intro = false;
  renderRail();
  settingsTab()?.click();
  const input = await waitFor(keyField, 3000).catch(() => null);
  if (!input) return;
  guardKeyField();
  input.classList.add('da-hint');
  input.focus({ preventScroll: true });
  input.scrollIntoView({ block: 'center' });
}

function leaveSetup() {
  state.setup = false;
  state.intro = false;
  clearHints();
  void openChat();
  renderRail();
}

async function enterLive() {
  Object.assign(state, { live: true, setup: false, confirming: false });
  cam.auto = true;
  frameSigs.clear();
  clearHints();
  renderRail();
  await render(true);
  // The Settings panel shows "Saved"; then the chat, ready for a task on what is selected.
  await sleep(900);
  if (!state.live) return;
  await openChat();
  if (!$('textarea[disabled]', pdoc())) { $('.scope-action', pdoc())?.click(); await sleep(150); }
  pushSelection();
  const field = $('textarea:not([disabled])', pdoc());
  if (field) { field.classList.add('da-hint'); field.addEventListener('input', () => field.classList.remove('da-hint'), { once: true }); }
}

/* ---------- The board: the canvas, as Figma shows it ----------
   A world layer holds the top-level frames at their canvas coordinates; the camera (pan and zoom) is one transform on
   it. Annotations on layers live inside the world and keep a constant size on screen (--s is the zoom). Frame titles,
   hover and selection outlines, the marquee and the drop line are drawn over it in screen space. */
const world = el('div', 'da-world');
const overlay = el('div', 'da-overlay');
const titlesLayer = el('div', 'da-titles');
const marksLayer = el('div', 'da-marks');
const hintBar = el('p', 'da-hintbar');
overlay.append(titlesLayer, marksLayer);
board.replaceChildren(world, overlay, hintBar);
board.tabIndex = 0;
board.setAttribute('aria-label', 'Canvas');

const frameEls = new Map();
const frameSigs = new Map();
const frameIssues = new Map();
const titleEls = new Map();

const fill = node => node.fills?.find(f => f.type === 'SOLID' && f.visible !== false);
const rtl = text => /[֐-ࣿ]/.test(text);
const placeholder = /(\{[^{}\s]+\})/;
function setText(box, characters) {
  box.replaceChildren(...characters.split(placeholder).filter(Boolean).map(part => placeholder.test(part) ? el('span', 'n-var', part) : document.createTextNode(part)));
}

async function snapshot(c) {
  const frames = [];
  for (const id of c.top) {
    const frame = await c.read(id);
    // The component sheet sits on its own page in the shipped file; here it is left off the board.
    if (!frame || frame.visible === false || frame.name === 'Icons') continue;
    frames.push({ frame, nodes: await c.subtree(id) });
  }
  return frames;
}

/** Each frame's part in the task: the source, the newest copy per locale, older copies, anything else. */
function assignRoles(frames) {
  const roles = new Map();
  const source = frames.find(({ frame }) => frame.name === SCREEN);
  if (source) roles.set(source.frame.id, 'src');
  for (const locale of LOCALES) {
    const copies = frames.filter(({ frame }) => frame.name === SCREEN + locale.suffix);
    copies.forEach(({ frame }, index) => roles.set(frame.id, index === copies.length - 1 ? locale.key : 'old'));
  }
  state.roles = roles;
}

const roleOf = id => state.roles.get(id) ?? 'other';
const sourceFrame = () => state.frames.find(({ frame }) => roleOf(frame.id) === 'src')?.frame ?? null;
const slotBox = (source, slot, row = 0) => ({ x: source.box.x + slot * (FRAME_W + GAP), y: source.box.y + row * (FRAME_H + ROW_GAP), width: FRAME_W, height: FRAME_H });

/* The plugin places each copy under its source, as it does in Figma. The tour reads better with the copies beside
   the source, so it moves each new copy into its slot (older copies go down a row). Only when the set of copies
   changes: a frame the reader drags stays where they put it. Live, the plugin's own placement stands. */
async function arrange(c, frames) {
  const source = frames.find(({ frame }) => roleOf(frame.id) === 'src')?.frame;
  if (!source || state.live) return false;
  let moved = false;
  for (const locale of LOCALES) {
    const copies = frames.filter(({ frame }) => frame.name === SCREEN + locale.suffix).map(({ frame }) => frame);
    const key = copies.map(frame => frame.id).join();
    if (state.arranged[locale.key] === key) continue;
    state.arranged[locale.key] = key;
    for (const [row, frame] of [...copies].reverse().entries()) {
      const { x, y } = slotBox(source, locale.slot, row);
      if (frame.box.x !== x || frame.box.y !== y) { await c.moveTo(frame.id, x, y); moved = true; }
    }
  }
  return moved;
}

/** Draws one frame's layers into its element, at the frame's canvas position (or `at`). */
function drawFrame(host, data, at = data.frame.box) {
  const [frame, ...nodes] = data.nodes;
  const fx = frame.box.x, fy = frame.box.y;
  const byId = new Map(data.nodes.map(node => [node.id, node]));
  host.replaceChildren();
  Object.assign(host.style, { left: `${at.x}px`, top: `${at.y}px`, width: `${frame.box.width}px`, height: `${frame.box.height}px` });
  const frameFill = fill(frame);
  host.style.background = frameFill ? frameFill.color : '#ffffff';
  const skipped = new Set();
  for (const node of nodes) {
    const parent = byId.get(node.parentId);
    // An icon instance is drawn as its glyph; its inner shapes are not. Hidden layers and their children are not.
    if (node.visible === false || skipped.has(node.parentId) || parent?.type === 'INSTANCE') { skipped.add(node.id); continue; }
    const box = el('div', `n n--${node.type.toLowerCase()}`);
    box.dataset.id = node.id;
    Object.assign(box.style, { left: `${node.box.x - fx}px`, top: `${node.box.y - fy}px`, width: `${node.box.width}px`, height: `${node.box.height}px` });
    if (node.type === 'INSTANCE') { box.classList.add(/close/i.test(node.name) ? 'n--icon-close' : /check/i.test(node.name) ? 'n--icon-check' : 'n--icon-back'); host.append(box); continue; }
    if (node.cornerRadius) box.style.borderRadius = `${node.cornerRadius}px`;
    if (node.type === 'ELLIPSE') box.style.borderRadius = '50%';
    const paint = fill(node);
    const line = node.strokes?.find(f => f.type === 'SOLID' && f.visible !== false);
    if (line && node.type !== 'TEXT') box.style.boxShadow = `inset 0 0 0 ${node.strokeWeight ?? 1}px ${line.color}`;
    if (node.type === 'TEXT') {
      const text = node.text;
      setText(box, text.characters);
      box.style.fontSize = `${text.fontSize}px`;
      box.style.lineHeight = `${Math.round(text.fontSize * 1.21)}px`;
      if (/bold|semi/i.test(text.fontStyle ?? '')) box.style.fontWeight = '600';
      box.style.textAlign = (text.align ?? 'LEFT').toLowerCase();
      if (rtl(text.characters)) box.dir = 'rtl';
      box.dataset.resize = text.autoResize ?? 'NONE';
      if (text.autoResize === 'HEIGHT' || text.autoResize === 'WIDTH_AND_HEIGHT') box.style.height = 'auto';
      if (text.autoResize === 'WIDTH_AND_HEIGHT') box.style.whiteSpace = 'nowrap';
      if (paint) box.style.color = paint.color;
      if (parent?.name === 'Button') box.classList.add('n--label');
    } else {
      if (IMAGES[node.name]) { const [x, y] = IMAGES[node.name]; box.classList.add('n--image'); box.style.backgroundPosition = `${-x}px ${-y}px`; }
      else if (node.name === 'Button' && !paint) box.classList.add('n--button');
      else if (paint) box.style.background = paint.color;
    }
    host.append(box);
  }
  return { byId, frameId: frame.id };
}

/** What overflows on a drawn frame: a fixed text box its text does not fit, or a child wider than its parent. */
function overflowsOn(host, layout) {
  const found = new Set();
  for (const box of host.querySelectorAll('.n--text')) {
    if (box.dataset.resize === 'NONE' && (box.scrollHeight > box.clientHeight + 2 || box.scrollWidth > box.clientWidth + 2)) found.add(box.dataset.id);
  }
  for (const node of layout.byId.values()) {
    const parent = layout.byId.get(node.parentId);
    if (!parent || parent.id === layout.frameId || node.visible === false) continue;
    if (node.box.x + node.box.width > parent.box.x + parent.box.width + 0.5) found.add(parent.id);
  }
  return found;
}

/** A label over a node; the agent's own marks also get Figma's four selection handles. */
function tagOn(box, kind) {
  box.querySelectorAll('.n-tag, .n-h').forEach(node => node.remove());
  box.append(el('span', `n-tag n-tag--${kind}`, t(COPY.tags[kind])));
  if (kind === 'write' || kind === 'lesson') for (const corner of ['tl', 'tr', 'bl', 'br']) box.append(el('span', `n-h n-h--${corner}`));
}

function decorate(host, role) {
  const now = Date.now();
  const tour = !state.live;
  let lessonTagged = false;
  for (const box of host.querySelectorAll('.n')) {
    const id = box.dataset.id;
    if (state.designer.has(id)) { box.classList.add('is-designer'); tagOn(box, 'designer'); }
    else if (state.issues.has(id)) { box.classList.add('is-issue'); tagOn(box, 'issue'); }
    else if ((state.fixed.get(id) ?? 0) > now) { box.classList.add('is-fixed'); tagOn(box, 'fixed'); }
    else if (tour && role === 'ja' && state.step >= 4 && box.textContent.includes(EDIT.prefer)) {
      // Every line the lesson changed is outlined; one label says why.
      box.classList.add('is-lesson');
      if (!lessonTagged) { tagOn(box, 'lesson'); lessonTagged = true; }
    }
    if (tour && state.step === 1 && id === state.target) { box.classList.add('is-target'); tagOn(box, 'target'); }
    if (tour && state.step === 1 && role === 'ja' && box.classList.contains('n--text')) box.classList.add('is-editable');
  }
}

/* Labels sit above their line, at its start. One that would cover another label or a line of the screen tries the
   line's other end, then under the line. The less important labels are left out if every place is taken (their
   outline stays); the ones the reader acts on or looks for (target, designer, issue, lesson) take the least covered
   place. */
const TAG_ORDER = ['target', 'designer', 'issue', 'lesson', 'fixed', 'write'];
const TAG_PLACES = [[], ['is-end'], ['is-below'], ['is-below', 'is-end']];
function settleTags(host) {
  const tags = [...host.querySelectorAll('.n-tag')].sort((a, b) => TAG_ORDER.indexOf(kindOf(a)) - TAG_ORDER.indexOf(kindOf(b)));
  const frame = host.getBoundingClientRect();
  const placed = [];
  const covered = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left) + 4) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) + 4);
  for (const tag of tags) {
    const own = tag.parentElement;
    const lines = [...host.querySelectorAll('.n--text, .n--instance')].filter(line => line !== own && !line.contains(own)).map(line => line.getBoundingClientRect());
    const cost = rect => placed.reduce((sum, other) => sum + 1000 * covered(rect, other), 0) + lines.reduce((sum, line) => sum + covered(rect, line), 0)
      + (rect.left < frame.left || rect.right > frame.right ? 1e6 : 0);
    let best = null;
    for (const place of TAG_PLACES) {
      tag.classList.remove('is-below', 'is-end', 'is-hidden');
      tag.classList.add(...place);
      const rect = tag.getBoundingClientRect();
      const score = cost(rect);
      if (!best || score < best.score) best = { place, rect, score };
      if (!score) break;
    }
    tag.classList.remove('is-below', 'is-end');
    if (best.score && !['target', 'designer', 'issue', 'lesson'].includes(kindOf(tag))) { tag.classList.add('is-hidden'); continue; }
    tag.classList.add(...best.place);
    placed.push(best.rect);
  }
}
const kindOf = tag => [...tag.classList].find(name => name.startsWith('n-tag--'))?.slice(7) ?? 'write';

/** One look at the canvas, drawn: only the frames whose layers or annotations changed are redrawn. */
async function draw(force) {
  // A drag or an edit in progress owns its layers until it ends.
  if (state.gesture?.kind === 'drag' || state.editing) return;
  const c = canvas();
  if (!c?.daReady || c.daStale) return;
  let frames = await snapshot(c);
  assignRoles(frames);
  if (MODE === 'hero' || !state.live) {
    if (await arrange(c, frames)) { frames = await snapshot(c); assignRoles(frames); }
  }
  if (state.gesture?.kind === 'drag' || state.editing || c.daStale) return;
  state.frames = frames;
  state.all = new Map(frames.flatMap(({ nodes }) => nodes.map(node => [node.id, node])));
  const kept = state.selection.filter(id => state.all.has(id));
  if (kept.length !== state.selection.length) { state.selection = kept; pushSelection(); }
  if (state.hover && !state.all.has(state.hover)) state.hover = null;

  // Texts the agent changed since the last look flash as its writes.
  const changed = new Set();
  for (const { nodes } of frames) for (const node of nodes) {
    if (node.type !== 'TEXT') continue;
    const before = state.texts.get(node.id);
    if (before !== undefined && before !== node.text.characters && !state.designer.has(node.id)) changed.add(node.id);
    state.texts.set(node.id, node.text.characters);
  }
  state.target = frames.find(({ frame }) => roleOf(frame.id) === 'ja')?.nodes.find(isTarget)?.id ?? null;

  const now = Date.now();
  const fixedLive = [...state.fixed.values()].filter(until => until > now).length;
  const decor = [state.step, lang, state.live, [...state.designer].join(), fixedLive, state.target].join('|');
  const seen = new Set();
  for (const data of frames) {
    const { frame, nodes } = data;
    const role = roleOf(frame.id);
    seen.add(frame.id);
    let host = frameEls.get(frame.id);
    const fresh = !host;
    if (fresh) {
      host = el('div', 'da-frame');
      host.dataset.id = frame.id;
      host.addEventListener('animationend', () => host.classList.remove('is-fresh', 'is-rtl'));
      frameEls.set(frame.id, host);
      world.append(host);
    }
    const sig = JSON.stringify(nodes.map(n => [n.id, n.box, n.name, n.visible, n.text?.characters, n.text?.autoResize, n.text?.fontSize, n.fills, n.layout?.primaryAxisSizing])) + role + decor;
    const flashes = nodes.filter(node => changed.has(node.id)).map(node => node.id);
    if (!force && !fresh && sig === frameSigs.get(frame.id) && !flashes.length) continue;
    frameSigs.set(frame.id, sig);
    const layout = drawFrame(host, data);
    const found = overflowsOn(host, layout);
    for (const id of [...state.issues]) if (layout.byId.has(id) && !found.has(id)) { state.issues.delete(id); state.fixed.set(id, now + 4200); }
    for (const id of found) state.issues.add(id);
    frameIssues.set(frame.id, found.size);
    decorate(host, role);
    settleTags(host);
    for (const id of flashes) {
      const box = host.querySelector(`[data-id="${CSS.escape(id)}"]`);
      if (box && !box.classList.contains('is-issue')) { box.classList.add('is-writing'); tagOn(box, 'write'); setTimeout(() => { box.classList.remove('is-writing'); box.querySelectorAll('.n-tag--write, .n-h').forEach(node => node.remove()); }, 1400); }
    }
    if (fresh) host.classList.add('is-fresh', ...(role === 'ar' ? ['is-rtl'] : []));
  }
  for (const [id, host] of frameEls) if (!seen.has(id)) { host.remove(); frameEls.delete(id); frameSigs.delete(id); frameIssues.delete(id); }
  fitAuto({ animate: cam.placed });
  requestPaint();
}

let drawing = Promise.resolve();
/** Draws once the previous look is done; `force` redraws every frame. */
function render(force = false) {
  drawing = drawing.then(() => draw(force)).catch(() => { /* the plugin is reloading */ });
  return drawing;
}

async function loop() {
  for (;;) {
    await render();
    await sleep(180);
  }
}

/* ---------- The camera ---------- */
const cam = { x: 0, y: 0, z: 0.4, auto: true, placed: false, anim: 0, home: '' };
const NARROW = matchMedia('(max-width: 760px)');

function applyCamera() {
  world.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})`;
  world.style.setProperty('--s', String(cam.z));
  if (zoomPct) zoomPct.textContent = `${Math.round(cam.z * 100)}%`;
  requestPaint();
}

function moveCamera(target, animate) {
  cancelAnimationFrame(cam.anim);
  cam.placed = true;
  if (!animate || reducedMotion) { Object.assign(cam, target); applyCamera(); return; }
  const from = { x: cam.x, y: cam.y, z: cam.z };
  const start = performance.now();
  const step = time => {
    const p = Math.min(1, (time - start) / 620);
    const e = 1 - Math.pow(1 - p, 3);
    cam.x = from.x + (target.x - from.x) * e;
    cam.y = from.y + (target.y - from.y) * e;
    cam.z = from.z + (target.z - from.z) * e;
    applyCamera();
    if (p < 1) cam.anim = requestAnimationFrame(step);
  };
  cam.anim = requestAnimationFrame(step);
}

const padding = () => MODE === 'hero' ? { top: 26, right: 8, bottom: 8, left: 8 }
  : NARROW.matches ? { top: 30, right: 4, bottom: 8, left: 4 }
  : { top: 40, right: 28, bottom: 40, left: 28 };

function cameraFor(rect, maxZ = 1) {
  const pad = padding();
  const w = board.clientWidth, h = board.clientHeight;
  const z = clamp(Math.min((w - pad.left - pad.right) / rect.width, (h - pad.top - pad.bottom) / rect.height), 0.05, maxZ);
  return {
    x: pad.left + (w - pad.left - pad.right - rect.width * z) / 2 - rect.x * z,
    y: pad.top + (h - pad.top - pad.bottom - rect.height * z) / 2 - rect.y * z,
    z,
  };
}

function boundsOf(boxes) {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y));
  return { x, y, width: Math.max(...boxes.map(b => b.x + b.width)) - x, height: Math.max(...boxes.map(b => b.y + b.height)) - y };
}

/** Where the camera rests: on what is on the canvas now — one screen before the run, the row of copies after it. */
function homeRect() {
  const source = sourceFrame();
  if (!source) return null;
  // One frame fills a phone: the source until its Japanese copy lands, then the copy, where the reader's edit happens.
  if (NARROW.matches && !state.live) return state.frames.find(({ frame }) => roleOf(frame.id) === 'ja')?.frame.box ?? source.box;
  // A run leaves its earlier copies below; the view stays on the newest row.
  const shown = state.frames.filter(({ frame }) => state.live || roleOf(frame.id) !== 'old');
  return boundsOf(shown.map(({ frame }) => frame.box));
}

function fitAuto({ animate = true, force = false } = {}) {
  if (!cam.auto || !board.clientWidth) return;
  const rect = homeRect();
  if (!rect) return;
  const key = `${JSON.stringify(rect)}${board.clientWidth}x${board.clientHeight}`;
  if (!force && key === cam.home) return;
  cam.home = key;
  moveCamera(cameraFor(rect), animate);
}

function zoomAt(px, py, factor) {
  cancelAnimationFrame(cam.anim);
  const z = clamp(cam.z * factor, 0.05, 4);
  cam.x = px - (px - cam.x) * (z / cam.z);
  cam.y = py - (py - cam.y) * (z / cam.z);
  cam.z = z;
  cam.auto = false;
  applyCamera();
}

/** The plugin asked to show layers (a line of its report): select them and bring them into view, as Figma does. */
function focusOn(ids) {
  const found = ids.filter(id => state.all.has(id));
  if (!found.length) return 0;
  select(found);
  cam.auto = false;
  moveCamera(cameraFor(boundsOf(found.map(id => state.all.get(id).box)), 1), true);
  return found.length;
}

/* ---------- Selection: the board's, which is the plugin's ---------- */
const CONTAINERS = new Set(['FRAME', 'SECTION', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE', 'GROUP']);
/** The selection as the plugin's sandbox reports it (summarizeSelection in the plugin). */
function selectionSummary() {
  const nodes = state.selection.map(id => state.all.get(id)).filter(Boolean);
  const containers = nodes.filter(node => CONTAINERS.has(node.type));
  const textCount = nodes.filter(node => node.type === 'TEXT').length;
  const otherCount = nodes.length - containers.length - textCount;
  const kind = !nodes.length ? 'none' : containers.length === nodes.length ? 'frames' : textCount === nodes.length ? 'text' : 'mixed';
  return {
    pageId: PAGE.id, pageName: PAGE.name, kind, count: nodes.length,
    containers: containers.slice(0, 50).map(node => ({ id: node.id, name: node.name, type: node.type, width: Math.round(node.box.width), height: Math.round(node.box.height) })),
    textCount, otherCount, ids: nodes.slice(0, 200).map(node => node.id),
  };
}
const pushSelection = () => pwin()?.postMessage({ pluginMessage: { rpc: 1, kind: 'event', name: 'selection', payload: selectionSummary() } }, '*');

function select(ids) {
  const next = [...new Set(ids)].filter(id => state.all.has(id));
  if (next.join() === state.selection.join()) return;
  state.selection = next;
  pushSelection();
  requestPaint();
}

/** Selects the source screen, as a designer does before handing it over, and waits until the plugin shows it. */
async function selectSource() {
  const source = sourceFrame();
  if (!source) return;
  select([source.id]);
  const shown = () => ($('.scope', pdoc())?.textContent ?? '').includes(SCREEN);
  // The plugin asks for the selection as it mounts and keeps that answer: the event goes again until it shows.
  for (let tries = 0; tries < 14 && !shown(); tries += 1) { pushSelection(); await sleep(150); }
}

const chainOf = id => { const chain = []; for (let node = state.all.get(id); node; node = node.parentId ? state.all.get(node.parentId) : null) chain.push(node.id); return chain; };
const topOf = id => chainOf(id).at(-1);

/* What a click selects, as in Figma: the outermost layer inside a top-level frame; with something selected, the layer
   at that same depth; ⌘/Ctrl, the deepest. Double-click goes one level down. */
function pick(id, deep) {
  const chain = chainOf(id);
  if (!chain.length) return null;
  if (deep) return chain[0];
  const context = state.selection.length ? state.all.get(state.selection[0])?.parentId : null;
  if (context) { const at = chain.indexOf(context); if (at > 0) return chain[at - 1]; }
  return chain.length > 1 ? chain[chain.length - 2] : chain[0];
}

function hitAt(target) {
  const title = target.closest?.('.da-title[data-id]');
  if (title) return { id: title.dataset.id, title: true };
  const node = target.closest?.('[data-id]');
  if (!node || !world.contains(node)) return null;
  return { id: node.dataset.id };
}

/* ---------- The overlay: titles, outlines, the marquee, the drop line ---------- */
let paintQueued = false;
function requestPaint() {
  if (paintQueued) return;
  paintQueued = true;
  requestAnimationFrame(() => { paintQueued = false; paint(); });
}

const toScreen = box => ({ left: box.x * cam.z + cam.x, top: box.y * cam.z + cam.y, width: box.width * cam.z, height: box.height * cam.z });
const toWorld = point => ({ x: (point.x - cam.x) / cam.z, y: (point.y - cam.y) / cam.z });

/** A node's box on the canvas, following a drag in progress. */
function liveBox(id) {
  const box = state.all.get(id)?.box;
  const g = state.gesture;
  if (!box || g?.kind !== 'drag' || !g.moving.has(id)) return box;
  return { ...box, x: box.x + g.delta.x, y: box.y + g.delta.y };
}

function rectEl(className, rect) {
  const node = el('div', className);
  Object.assign(node.style, { left: `${Math.round(rect.left)}px`, top: `${Math.round(rect.top)}px`, width: `${Math.round(rect.width)}px`, height: `${Math.round(rect.height)}px` });
  return node;
}

function paintTitle(key, box, { id, badge, name, status, tone, kind }) {
  let node = titleEls.get(key);
  if (!node) {
    node = el('div', 'da-title');
    node.append(el('span', 'da-title__badge'), el('span', 'da-title__name'), el('span', 'da-title__state'));
    titleEls.set(key, node);
    titlesLayer.append(node);
  }
  const s = toScreen(box);
  node.hidden = s.width < 44;
  Object.assign(node.style, { left: `${Math.round(s.left)}px`, top: `${Math.round(s.top - 22)}px`, width: `${Math.round(s.width)}px` });
  if (id) node.dataset.id = id; else delete node.dataset.id;
  node.dataset.kind = kind;
  node.classList.toggle('is-selected', Boolean(id) && state.selection.includes(id));
  node.classList.toggle('is-hover', Boolean(id) && state.hover === id && !state.selection.includes(id));
  const [badgeEl, nameEl, stateEl] = node.children;
  badgeEl.textContent = badge ?? '';
  badgeEl.hidden = !badge;
  nameEl.textContent = name;
  stateEl.textContent = status ?? '';
  stateEl.dataset.tone = tone ?? '';
}

function paint() {
  const keep = new Set();
  for (const { frame } of state.frames) {
    const role = roleOf(frame.id);
    const issues = frameIssues.get(frame.id) ?? 0;
    const copy = role === 'ja' || role === 'ar';
    keep.add(frame.id);
    paintTitle(frame.id, liveBox(frame.id), {
      id: frame.id, badge: COPY.badges[role], name: frame.name, kind: role,
      status: copy ? (issues ? COPY.issues[lang](issues) : '✓') : '', tone: copy ? (issues ? 'issue' : 'ok') : '',
    });
  }
  for (const [key, node] of titleEls) if (!keep.has(key)) { node.remove(); titleEls.delete(key); }

  const marks = [];
  const g = state.gesture;
  if (state.hover && !state.selection.includes(state.hover) && !g && state.all.has(state.hover)) marks.push(rectEl('da-hov', toScreen(liveBox(state.hover))));
  const boxes = state.selection.map(liveBox).filter(Boolean);
  if (boxes.length) {
    if (boxes.length > 1) for (const box of boxes) marks.push(rectEl('da-sel da-sel--item', toScreen(box)));
    const bounds = boundsOf(boxes);
    const s = toScreen(bounds);
    const frameBox = rectEl('da-sel', s);
    for (const corner of ['tl', 'tr', 'bl', 'br']) frameBox.append(el('i', `da-handle da-handle--${corner}`));
    marks.push(frameBox);
    if (!state.editing) {
      const size = el('span', 'da-size', `${Math.round(bounds.width)} × ${Math.round(bounds.height)}`);
      Object.assign(size.style, { left: `${Math.round(s.left + s.width / 2)}px`, top: `${Math.round(s.top + s.height + 8)}px` });
      marks.push(size);
    }
  }
  if (g?.kind === 'drag' && g.line) marks.push(rectEl('da-insert', toScreen(g.line)));
  if (g?.kind === 'marquee') {
    const left = Math.min(g.start.x, g.now.x), top = Math.min(g.start.y, g.now.y);
    marks.push(rectEl('da-marquee', { left, top, width: Math.abs(g.now.x - g.start.x), height: Math.abs(g.now.y - g.start.y) }));
  }
  marksLayer.replaceChildren(...marks);
}

/* ---------- Pointer, wheel and keys ---------- */
let spaceHeld = false;
const local = event => { const r = board.getBoundingClientRect(); return { x: event.clientX - r.left, y: event.clientY - r.top }; };
const interactive = () => MODE !== 'hero';

/* What a drag does, as in Figma: frames and layers whose parent has no auto layout move; a layer in an auto-layout
   parent is reordered among its siblings; a layer inside an instance does not move. */
function dragPlan(ids) {
  const nodes = ids.map(id => state.all.get(id)).filter(Boolean);
  if (!nodes.length || nodes.some(node => node.insideInstance)) return null;
  if (nodes.every(node => !node.parentId)) return { mode: 'move', ids };
  const parentId = nodes[0].parentId;
  if (nodes.some(node => node.parentId !== parentId)) return null;
  const parent = state.all.get(parentId);
  const mode = parent?.layout?.mode ?? 'NONE';
  if (mode === 'NONE' || nodes.every(node => node.positioning === 'ABSOLUTE')) return { mode: 'move', ids };
  if (nodes.length === 1 && (mode === 'HORIZONTAL' || mode === 'VERTICAL')) return { mode: 'reorder', ids, parentId, axis: mode === 'HORIZONTAL' ? 'x' : 'y', from: parent.childIds.indexOf(nodes[0].id) };
  return null;
}

function descendantsOf(id, into = new Set()) {
  into.add(id);
  for (const child of state.all.get(id)?.childIds ?? []) descendantsOf(child, into);
  return into;
}

function startDrag(g) {
  const plan = dragPlan(g.ids);
  if (!plan) { g.kind = 'still'; return; }
  const moving = new Set();
  for (const id of plan.ids) descendantsOf(id, moving);
  const els = [];
  for (const id of plan.ids) {
    if (!state.all.get(id).parentId) { const host = frameEls.get(id); if (host) els.push(host); continue; }
    const host = frameEls.get(topOf(id));
    for (const box of host?.querySelectorAll('[data-id]') ?? []) if (moving.has(box.dataset.id)) els.push(box);
  }
  Object.assign(g, plan, { kind: 'drag', moving, els, delta: { x: 0, y: 0 }, index: null, line: null });
  for (const node of els) node.classList.add('is-lifted');
  cam.auto = false;
  board.classList.add('is-dragging');
}

function updateDrag(g, point) {
  g.delta = { x: (point.x - g.start.x) / cam.z, y: (point.y - g.start.y) / cam.z };
  for (const node of g.els) node.style.translate = `${g.delta.x}px ${g.delta.y}px`;
  if (g.mode === 'reorder') dropPlace(g, toWorld(point));
  requestPaint();
}

/** Where a reordered layer would drop: before the first sibling whose middle is past the pointer. */
function dropPlace(g, at) {
  const parent = state.all.get(g.parentId);
  const flow = parent.childIds.filter(id => id !== g.ids[0]);
  const siblings = flow.map(id => state.all.get(id)).filter(node => node && node.visible !== false && node.positioning !== 'ABSOLUTE');
  const horizontal = g.axis === 'x';
  const middle = node => horizontal ? node.box.x + node.box.width / 2 : node.box.y + node.box.height / 2;
  const before = siblings.find(node => (horizontal ? at.x : at.y) < middle(node));
  const last = siblings.at(-1);
  g.index = before ? flow.indexOf(before.id) : last ? flow.indexOf(last.id) + 1 : 0;
  const half = (parent.layout.itemSpacing ?? 0) / 2;
  const pad = parent.layout.padding ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const edge = before ? (horizontal ? before.box.x : before.box.y) - half : last ? (horizontal ? last.box.x + last.box.width : last.box.y + last.box.height) + half : (horizontal ? parent.box.x + pad.left : parent.box.y + pad.top);
  const thick = 2 / cam.z;
  g.line = horizontal
    ? { x: edge - thick / 2, y: parent.box.y + pad.top, width: thick, height: parent.box.height - pad.top - pad.bottom }
    : { x: parent.box.x + pad.left, y: edge - thick / 2, width: parent.box.width - pad.left - pad.right, height: thick };
}

async function commitDrag(g) {
  const c = canvas();
  g.kind = 'commit';
  try {
    if (g.mode === 'move') {
      const dx = Math.round(g.delta.x), dy = Math.round(g.delta.y);
      if (dx || dy) for (const id of g.ids) await c.moveBy(id, dx, dy);
    } else if (g.mode === 'reorder' && g.index !== null && g.index !== g.from) {
      await c.reparent(g.ids[0], g.parentId, g.index);
    }
  } catch (error) { console.warn('[demo] drag', error); }
  state.gesture = null;
  await render();
  for (const node of g.els) { node.style.translate = ''; node.classList.remove('is-lifted'); }
  board.classList.remove('is-dragging');
  requestPaint();
}

function marqueeSelect(g) {
  const a = toWorld(g.start), b = toWorld(g.now);
  const r = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), right: Math.max(a.x, b.x), bottom: Math.max(a.y, b.y) };
  const hits = state.frames.map(({ frame }) => frame).filter(({ box }) => box.x < r.right && box.x + box.width > r.x && box.y < r.bottom && box.y + box.height > r.y).map(frame => frame.id);
  select([...g.base, ...hits]);
}

board.addEventListener('pointerdown', event => {
  if (!interactive()) return;
  // The zoom control and the hint sit over the board: their clicks are not canvas gestures.
  if (event.target.closest('.da-zoom, .da-hintbar')) return;
  if (state.editing && event.target.closest('.is-editing')) return;
  board.focus({ preventScroll: true });
  const point = local(event);
  if (event.pointerType === 'touch') { state.gesture = { kind: 'tap', start: point, at: Date.now(), hit: hitAt(event.target) }; return; }
  if (event.button === 1 || (event.button === 0 && spaceHeld)) {
    event.preventDefault();
    cancelAnimationFrame(cam.anim);
    state.gesture = { kind: 'pan', start: point, from: { x: cam.x, y: cam.y } };
    cam.auto = false;
    board.setPointerCapture(event.pointerId);
    board.classList.add('is-panning');
    return;
  }
  if (event.button !== 0) return;
  const hit = hitAt(event.target);
  if (!hit) {
    if (!event.shiftKey) select([]);
    state.gesture = { kind: 'marquee', start: point, now: point, base: event.shiftKey ? state.selection.slice() : [] };
    board.setPointerCapture(event.pointerId);
    return;
  }
  const id = hit.title ? hit.id : pick(hit.id, event.metaKey || event.ctrlKey);
  if (!id) return;
  if (event.shiftKey) { select(state.selection.includes(id) ? state.selection.filter(other => other !== id) : [...state.selection, id]); return; }
  if (!state.selection.includes(id)) select([id]);
  state.gesture = { kind: 'press', start: point, ids: state.selection.slice() };
  board.setPointerCapture(event.pointerId);
});

board.addEventListener('pointermove', event => {
  if (!interactive()) return;
  const point = local(event);
  const g = state.gesture;
  if (!g) {
    const hit = event.pointerType === 'mouse' ? hitAt(event.target) : null;
    const id = hit ? (hit.title ? hit.id : pick(hit.id, event.metaKey || event.ctrlKey)) : null;
    if (id !== state.hover) { state.hover = id; requestPaint(); }
    return;
  }
  if (g.kind === 'pan') { cam.x = g.from.x + point.x - g.start.x; cam.y = g.from.y + point.y - g.start.y; applyCamera(); return; }
  if (g.kind === 'marquee') { g.now = point; marqueeSelect(g); requestPaint(); return; }
  if (g.kind === 'press' && Math.hypot(point.x - g.start.x, point.y - g.start.y) > 3) startDrag(g);
  if (g.kind === 'drag') updateDrag(g, point);
});

board.addEventListener('pointerleave', () => { if (state.hover && !state.gesture) { state.hover = null; requestPaint(); } });

board.addEventListener('pointerup', event => {
  const g = state.gesture;
  if (!g) return;
  board.classList.remove('is-panning');
  if (g.kind === 'drag') { void commitDrag(g); return; }
  state.gesture = null;
  if (g.kind === 'tap') tapped(g, local(event));
  requestPaint();
});

board.addEventListener('pointercancel', () => {
  const g = state.gesture;
  state.gesture = null;
  board.classList.remove('is-panning', 'is-dragging');
  if (g?.kind === 'drag') for (const node of g.els) { node.style.translate = ''; node.classList.remove('is-lifted'); }
  requestPaint();
});

/** A tap on a touch screen selects the layer under it (the deepest: there is no hover to aim with); a second tap on a
    selected text, or a tap on the tour's target, edits it. */
function tapped(g, point) {
  if (Math.hypot(point.x - g.start.x, point.y - g.start.y) > 10 || Date.now() - g.at > 700) return;
  if (!g.hit) { select([]); return; }
  const id = g.hit.id;
  const node = state.all.get(id);
  if (node?.type === 'TEXT' && canEdit(node) && (state.selection.includes(id) || id === state.target)) { select([id]); startEdit(id); return; }
  select([id]);
}

board.addEventListener('dblclick', event => {
  if (!interactive()) return;
  // The press before it captured the pointer, so the event's target is the board: look under the pointer instead.
  const hit = hitAt(document.elementFromPoint(event.clientX, event.clientY) ?? event.target);
  if (!hit || hit.title) return;
  const node = state.all.get(hit.id);
  if (node?.type === 'TEXT' && canEdit(node)) { select([node.id]); startEdit(node.id); return; }
  const chain = chainOf(hit.id);
  const at = chain.indexOf(state.selection[0]);
  if (at > 0) select([chain[at - 1]]);
});

board.addEventListener('wheel', event => {
  if (!interactive()) return;
  const point = local(event);
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault();
    zoomAt(point.x, point.y, Math.exp(-clamp(event.deltaY, -60, 60) * 0.01));
  } else if (!EMBEDDED) {
    // Standalone, the wheel pans, as in Figma; inside the case study it scrolls the page.
    event.preventDefault();
    cancelAnimationFrame(cam.anim);
    cam.x -= event.deltaX;
    cam.y -= event.deltaY;
    cam.auto = false;
    applyCamera();
  }
}, { passive: false });

board.addEventListener('keydown', event => {
  if (!interactive() || state.editing) return;
  const mod = event.metaKey || event.ctrlKey;
  if (event.key === ' ') { event.preventDefault(); if (!spaceHeld) { spaceHeld = true; board.classList.add('is-hand'); } }
  else if (event.key === 'Escape') { const first = state.all.get(state.selection[0]); select(first?.parentId ? [first.parentId] : []); }
  else if (event.shiftKey && (event.code === 'Digit1' || event.key === '!')) { event.preventDefault(); fitHome(); }
  else if (mod && (event.key === '=' || event.key === '+')) { event.preventDefault(); zoomAt(board.clientWidth / 2, board.clientHeight / 2, 1.25); }
  else if (mod && event.key === '-') { event.preventDefault(); zoomAt(board.clientWidth / 2, board.clientHeight / 2, 0.8); }
  else if (mod && event.key === '0') { event.preventDefault(); zoomAt(board.clientWidth / 2, board.clientHeight / 2, 1 / cam.z); }
});
board.addEventListener('keyup', event => { if (event.key === ' ') { spaceHeld = false; board.classList.remove('is-hand'); } });
board.addEventListener('blur', () => { spaceHeld = false; board.classList.remove('is-hand'); });

function fitHome() { cam.auto = true; fitAuto({ animate: true, force: true }); }

/* The zoom control, at the board's corner. */
const zoomBar = el('div', 'da-zoom');
const zoomOut = el('button', 'da-zoom__step', '−');
const zoomPct = el('button', 'da-zoom__pct', '40%');
const zoomIn = el('button', 'da-zoom__step', '+');
const zoomFit = el('button', 'da-zoom__fit');
for (const button of [zoomOut, zoomPct, zoomIn, zoomFit]) button.type = 'button';
zoomOut.addEventListener('click', () => zoomAt(board.clientWidth / 2, board.clientHeight / 2, 0.8));
zoomIn.addEventListener('click', () => zoomAt(board.clientWidth / 2, board.clientHeight / 2, 1.25));
zoomPct.addEventListener('click', () => zoomAt(board.clientWidth / 2, board.clientHeight / 2, 1 / cam.z));
zoomFit.addEventListener('click', fitHome);
zoomBar.append(zoomOut, zoomPct, zoomIn, zoomFit);
board.append(zoomBar);

/* ---------- Editing a text on the board, as a designer would ---------- */
/** Live, any text; in the tour, the Japanese copy's texts in step 2 (the edit the next runs learn from). */
function canEdit(node) {
  if (!interactive() || node?.type !== 'TEXT') return false;
  if (state.live) return true;
  return state.step === 1 && !state.busy && roleOf(topOf(node.id)) === 'ja';
}

function startEdit(id) {
  const box = frameEls.get(topOf(id))?.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (!box || box.isContentEditable) return;
  state.editing = id;
  state.hover = null;
  box.querySelectorAll('.n-tag, .n-h').forEach(node => node.remove());
  try { box.contentEditable = 'plaintext-only'; } catch { box.contentEditable = 'true'; }
  box.classList.add('is-editing');
  box.focus({ preventScroll: true });
  // As a double-click on a word in Figma: in the tour, the word to change is selected and the rest of the line stays.
  const range = document.createRange();
  const word = state.live ? null : [...box.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.data.includes(EDIT.avoid));
  if (word) { const at = word.data.indexOf(EDIT.avoid); range.setStart(word, at); range.setEnd(word, at + EDIT.avoid.length); }
  else range.selectNodeContents(box);
  getSelection().removeAllRanges();
  getSelection().addRange(range);
  requestPaint();
  const before = state.texts.get(id) ?? '';
  const commit = async () => {
    box.removeEventListener('blur', commit);
    box.contentEditable = 'false';
    box.classList.remove('is-editing');
    state.editing = null;
    const value = box.textContent.trim();
    frameSigs.delete(topOf(id));
    // In the tour, an edit that lost the rest of the sentence is put back: the lesson is about one word.
    if (!state.live && before.length > 12 && value.length < before.length / 2) { await render(); return; }
    if (value && value !== before) await designerEdit(id, value);
    else await render();
  };
  box.addEventListener('blur', commit);
  box.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); box.blur(); }
    if (event.key === 'Escape') { event.preventDefault(); box.textContent = before; box.blur(); }
  });
}

async function designerEdit(id, value) {
  await canvas().setText(id, value);
  state.designer.add(id);
  state.texts.set(id, value);
  await render();
  if (!state.live && state.step === 1 && value.includes(EDIT.prefer) && !value.includes(EDIT.avoid)) go(2);
}

/* ---------- The guide ---------- */
const rail = $('.da-rail');
const liveButton = el('button', 'da-live-btn');
liveButton.type = 'button';
rail?.querySelector('.da-guide__actions')?.prepend(liveButton);

function renderHint() {
  const parts = t(COPY.hint).filter((_, index) => index !== 2 || state.live || state.step === 1);
  hintBar.textContent = parts.join(' · ');
}

function renderRail() {
  renderHint();
  const run = state.live ? 'live' : state.setup ? 'setup' : state.intro ? 'intro' : 'tour';
  $('.da-live').textContent = t(state.live ? COPY.mode.live : COPY.mode.demo);
  app.dataset.run = run;
  app.dataset.step = String(state.step);
  app.dataset.busy = state.busy ? '1' : '';
  if (rail) {
    const list = rail.querySelector('.da-steps');
    list.replaceChildren(...STEPS.map((step, index) => {
      const item = el('li', 'da-step');
      item.dataset.state = index < state.step ? 'done' : index === state.step ? 'now' : 'next';
      item.append(el('span', 'da-step__num', index < state.step ? '✓' : String(index + 1)), el('span', 'da-step__title', t(step.title)));
      return item;
    }));
    const finished = state.step >= STEPS.length;
    const step = STEPS[Math.min(state.step, STEPS.length - 1)];
    const [title, body] = run === 'live' ? [t(COPY.liveRun.title), t(COPY.liveRun.body)]
      : run === 'setup' ? [t(COPY.setup.title), t(COPY.setup.body)]
      : run === 'intro' ? [t(COPY.intro.title), t(COPY.intro.body)]
      : [finished ? t(COPY.finished) : t(step.title), finished ? t(COPY.done) : state.confirming ? t(COPY.confirmHint) : t(step.body)];
    rail.querySelector('.da-guide__title').textContent = title;
    rail.querySelector('.da-guide__body').textContent = body;
    const next = rail.querySelector('.da-next');
    next.hidden = (run !== 'tour' && run !== 'intro') || finished;
    next.disabled = state.busy;
    next.textContent = run === 'intro' ? t(COPY.intro.demo) : state.busy ? t(COPY.working) : state.confirming ? t(step.confirm) : t(step.action);
    const reset = rail.querySelector('.da-reset');
    reset.hidden = run === 'intro';
    reset.textContent = run === 'live' ? t(COPY.liveRun.end) : run === 'setup' ? t(COPY.setup.back) : t(COPY.restart);
    liveButton.textContent = t(COPY.liveButton);
    liveButton.hidden = run !== 'tour' && run !== 'intro';
    liveButton.disabled = state.busy;
  }
  if (EMBEDDED) window.parent.postMessage({ type: 'design-agent:step', step: state.step, busy: state.busy, confirming: state.confirming, live: state.live }, PAGE_ORIGIN);
}

function go(step) { state.step = step; state.intro = false; state.confirming = false; renderRail(); void render(); }
async function busy(fn) { state.busy = true; renderRail(); try { await fn(); } finally { state.busy = false; renderRail(); } }

async function next() {
  if (state.busy || state.live || state.setup) return;
  // The opening choice: the reader picked the scripted demo, so the tour's steps begin.
  if (state.intro) { state.intro = false; renderRail(); return; }
  if (state.step === 0) await busy(async () => { await runTask(); go(1); });
  else if (state.step === 1) { const id = state.target; if (id) await designerEdit(id, (state.texts.get(id) ?? '').replace(EDIT.avoid, EDIT.prefer)); }
  else if (state.step === 2 && !state.confirming) {
    await busy(async () => { await runTask(); await waitFor(() => candidates() > 0, 8000).catch(() => {}); await openCandidates(); });
    state.confirming = true; renderRail();
    watchConfirm();
  } else if (state.step === 2 && state.confirming) { confirmButton()?.click(); }
  else if (state.step === 3) await busy(async () => { await runTask(); go(4); });
}

async function watchConfirm() {
  await waitFor(() => candidates() === 0 && !confirmButton(), 600000, 250).catch(() => {});
  if (state.step === 2 && !state.live && state.confirming) { await openChat(); go(3); }
}

function resetBoard() {
  // The canvas being replaced is not drawn again.
  if (canvas()) canvas().daStale = true;
  Object.assign(state, {
    intro: MODE === 'play', setup: false, live: false, provider: SCRIPTED.model.provider, keyFor: {}, confirming: false,
    designer: new Set(), issues: new Set(), fixed: new Map(), texts: new Map(), frames: [], all: new Map(), roles: new Map(),
    arranged: {}, selection: [], hover: null, target: null, editing: null, gesture: null,
  });
  for (const node of [...frameEls.values(), ...titleEls.values()]) node.remove();
  for (const map of [frameEls, frameSigs, frameIssues, titleEls]) map.clear();
  Object.assign(cam, { auto: true, placed: false, home: '' });
  requestPaint();
}

/** Back to the start: a fresh plugin, so a fresh canvas and library, and no key of the reader's anywhere. */
async function restart() {
  state.busy = true;
  resetBoard();
  renderRail();
  await preparePlugin();
  state.busy = false;
  go(0);
}

/* ---------- The hero: the first act, again and again while it is in view ---------- */
function inView() {
  try {
    const frame = window.frameElement;
    if (!frame) return document.visibilityState === 'visible';
    const rect = frame.getBoundingClientRect();
    return rect.bottom > 0 && rect.top < window.parent.innerHeight && window.parent.document.visibilityState === 'visible';
  } catch { return true; }
}

async function heroLoop() {
  for (let round = 0; ; round += 1) {
    await waitFor(inView, 1e9, 500);
    await sleep(round ? 400 : 900);
    await runTask().catch(() => {});
    await sleep(6500);
    if (reducedMotion) return;
    resetBoard();
    await preparePlugin();
  }
}

/* ---------- Static copy, language ---------- */
function renderStatic() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  const legend = $('.da-legend');
  legend.replaceChildren(...COPY.legend.map(([kind, label]) => { const item = el('li', `da-key da-key--${kind}`); item.append(el('i'), el('span', '', t(label))); return item; }));
  $('.da-note').textContent = t(COPY.note);
  // One screen, so no switch: the canvas bar names the page, as Figma's does.
  $('.da-screens').replaceChildren(el('span', 'da-file', PAGE.name));
  zoomFit.textContent = t(COPY.zoom.fit);
  zoomIn.setAttribute('aria-label', t(COPY.zoom.in));
  zoomOut.setAttribute('aria-label', t(COPY.zoom.out));
  renderRail();
  requestPaint();
}

function followPage() {
  if (!parentRoot) return;
  new MutationObserver(() => {
    const now = pageLang();
    if (now === lang) return;
    lang = now;
    frameSigs.clear();
    renderStatic();
    try { syncPluginLang(); guardKeyField(); } catch { /* reloading */ }
  }).observe(parentRoot, { attributes: true, attributeFilter: ['data-locale', 'lang'] });
}

/* On a phone the board's height follows its width: the demo tells the page how tall to make its frame (0: the page's
   own height applies). */
let postedHeight = -1;
function postHeight() {
  if (!EMBEDDED) return;
  const stage = document.querySelector('.da-stage');
  const height = NARROW.matches && stage ? Math.ceil(stage.getBoundingClientRect().bottom + scrollY + 4) : 0;
  if (height === postedHeight) return;
  postedHeight = height;
  window.parent.postMessage({ type: 'design-agent:height', height }, PAGE_ORIGIN);
}

new ResizeObserver(() => { if (cam.auto) fitAuto({ animate: false, force: true }); requestPaint(); postHeight(); }).observe(board);
NARROW.addEventListener('change', () => { if (cam.auto) fitAuto({ animate: false, force: true }); });

/* A page restored from the back-forward cache comes back as it was left, a key with it: it starts over instead. */
addEventListener('pagehide', () => { if (state.live) plugin.src = 'about:blank'; });
addEventListener('pageshow', event => { if (event.persisted) void restart(); });

/* ---------- Start ---------- */
applyCamera();
renderStatic();
followPage();
rail?.querySelector('.da-next').addEventListener('click', () => void next());
rail?.querySelector('.da-reset').addEventListener('click', () => { if (state.setup && !state.live) leaveSetup(); else void restart(); });
liveButton.addEventListener('click', () => void enterSetup());
await preparePlugin();
document.documentElement.dataset.ready = '1';
void loop();
if (MODE === 'hero') void heroLoop();
