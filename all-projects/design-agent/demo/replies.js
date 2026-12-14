/* The plugin preview answers with a scripted model (its src/dev/demo-model.ts). Two things it does not do, which the
   case study needs, are added here, in the page, by wrapping the preview's own fetch shim:

   1. Follow the lessons the designer confirmed. The real prompts carry them as
        - write "お支払い", not "支払う" [ja] [lesson-id]
      (src/agent/learning/prefs.ts preferenceLines). A translation reply gets those words swapped, and the agent's
      finish cites the lesson ids, so the report shows the lessons it used.
   2. Speak English on an English page: the scripted lines are Chinese; on an English page they are swapped for the
      English below.

   Everything else — the interface, the agent loop, the tools, the write executor, the checks, the learning flow — is
   the plugin's own code, unchanged. When the plugin's repository has this in its demo model, this file goes. */

const PREFERENCE = /- write "([^"]+)", not "([^"]+)"(?: \[([A-Za-z-]+)\])? \[([^\]\s]+)\]/g;

/** The confirmed wording preferences a prompt carries. */
export function preferencesIn(system) {
  return [...system.matchAll(PREFERENCE)].map(m => ({ prefer: m[1], avoid: m[2], locale: m[3] ?? null, id: m[4] }));
}

/* The scripted lines were written for the plugin's two evaluation screens; the demo shows one real screen (demo.js
   furnishScreen), so the lines that describe the screens are rewritten for it. The agent's counts stay its own. */
const SCREEN_NARRATION = [
  ['好的。我先加载本地化的工作方法，再读一遍这两个页面。', '好的。我先加载本地化的工作方法，再读一遍这个页面。'],
  [/两个页面共 (\d+) 段文字。按钮是固定宽度，法律声明是固定高度的文本框，这两处最容易出问题。先翻译日语。/, '页面共 $1 段文字。安全说明放在固定高度的文本框里，译文一长就放不下，最容易出问题。先翻译日语。'],
  [/检查还有 (\d+) 处没通过：按钮文字超出了固定宽度，法律声明在固定高度的文本框里放不下。我让按钮随文字变宽，让声明文本框自动增高。/, '检查还有 $1 处没通过：安全说明在固定高度的文本框里放不下。我让这些文本框随文字自动增高。'],
  ['已为两个付款页面各做了日语和阿拉伯语副本，原页面没有改动。术语按项目术语表处理；占位符 {amount} 和 {email} 全部保留。按钮已改为随文字变宽，法律声明改为自动增高。', '已为绑卡页做了日语和阿拉伯语副本，原页面没有改动；阿拉伯语副本已整体镜像。安全说明的文本框改为随文字自动增高。'],
  ['日语、阿拉伯语各 2 个副本，全部文字已写入并逐条读回核对', '日语、阿拉伯语各 1 个副本，全部文字已写入并逐条读回核对'],
  ['品牌名 Acme Pay 保留英文，请确认是否需要本地化', 'PCI-DSS、SecureCode、VISA 是认证和品牌名，保留英文，请确认'],
  ['按钮变宽后与页面边距的关系请目测确认', '返回箭头没有随阿拉伯语镜像，请确认是否换成指向右侧的图标'],
];
const toScreen = text => SCREEN_NARRATION.reduce((out, [from, to]) => (typeof from === 'string' ? out.split(from).join(to) : out.replace(from, to)), text);

const EN_LINES = [
  ['日语版本', 'Japanese version'],
  ['阿拉伯语版本', 'Arabic version'],
  ['检查并修正排版', 'Check and fix the layout'],
  ['整理需要你判断的地方', 'List what needs your call'],
  ['好的。我先加载本地化的工作方法，再读一遍这个页面。', 'OK. I’ll load the localization playbook, then read the screen.'],
  [/页面共 (\d+) 段文字。安全说明放在固定高度的文本框里，译文一长就放不下，最容易出问题。先翻译日语。/, 'The screen holds $1 strings. The security note sits in a fixed-height box, so a longer translation will not fit: the likely trouble spot. Japanese first.'],
  ['日语副本已创建。接着做阿拉伯语。', 'The Japanese copy is in. Arabic next.'],
  ['两种语言都已完成。', 'Both languages are done.'],
  [/检查还有 (\d+) 处没通过：安全说明在固定高度的文本框里放不下。我让这些文本框随文字自动增高。/, '$1 checks still fail: the security note does not fit its fixed-height box. I’ll let those boxes grow with their text.'],
  ['修正副本里的排版', 'Fix the layout in the copies'],
  ['已为绑卡页做了日语和阿拉伯语副本，原页面没有改动；阿拉伯语副本已整体镜像。安全说明的文本框改为随文字自动增高。', 'Japanese and Arabic copies of the add-card screen; the original is untouched, and the Arabic copy is mirrored. The security note’s box now grows with its text.'],
  ['日语、阿拉伯语各 1 个副本，全部文字已写入并逐条读回核对', 'One Japanese and one Arabic copy; every string written and read back'],
  ['PCI-DSS、SecureCode、VISA 是认证和品牌名，保留英文，请确认', 'PCI-DSS, SecureCode and VISA are certification and brand names, kept in English: please confirm'],
  ['返回箭头没有随阿拉伯语镜像，请确认是否换成指向右侧的图标', 'The back arrow was not mirrored for Arabic: confirm whether it should point right'],
  ['CVC/CVV 是卡面上的通用缩写，保留英文', 'CVC/CVV is the standard card abbreviation, kept in English'],
];

/* The check flags text left in English (UNCHANGED, for review). On this screen that is the CVC/CVV placeholder, which
   stays English on purpose; the agent says so for each copy, so the report explains it instead of listing it bare. */
const KEPT_CODE = { text: 'CVC/CVV', note: 'CVC/CVV 是卡面上的通用缩写，保留英文' };
async function keptCodeItems(win) {
  const canvas = win.__canvas;
  if (!canvas) return [];
  // A rerun makes new copies beside the old ones; this run's are the latest of each language.
  const latest = new Map();
  for (const id of canvas.top) {
    const locale = / — (ja|ar)$/.exec((await canvas.read(id))?.name ?? '')?.[1];
    if (locale) latest.set(locale, id);
  }
  const items = [];
  for (const id of latest.values()) {
    for (const node of await canvas.subtree(id)) {
      if (node.text?.characters === KEPT_CODE.text) items.push({ status: 'needs_review', nodeId: node.id, note: KEPT_CODE.note });
    }
  }
  return items;
}

const LESSON_NOTE = {
  zh: '日语按你确认过的用词偏好保留 MasterCard，写入后代码检查通过',
  en: 'Japanese keeps MasterCard, the wording you confirmed; the code check passed after writing',
};

const toEnglish = text => EN_LINES.reduce((out, [from, to]) => (typeof from === 'string' ? out.split(from).join(to) : out.replace(from, to)), text);

/** Every string inside a tool's input, mapped. */
const mapStrings = (value, fn) =>
  typeof value === 'string' ? fn(value)
    : Array.isArray(value) ? value.map(item => mapStrings(item, fn))
      : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapStrings(v, fn)]))
        : value;

/** The SSE text as its events (the scripted shim writes `data: {json}` blocks). */
const parse = raw => raw.split('\n\n').map(chunk => chunk.trim()).filter(chunk => chunk.startsWith('data: ')).map(chunk => JSON.parse(chunk.slice(6)));

/** Events → content blocks (text, or a tool with its JSON input), plus what comes before and after them. */
function blocksOf(events) {
  const head = [], tail = [], blocks = [];
  for (const event of events) {
    if (event.type === 'content_block_start') blocks[event.index] = { start: event.content_block, text: '', json: '' };
    else if (event.type === 'content_block_delta') {
      const block = blocks[event.index];
      if (event.delta.type === 'text_delta') block.text += event.delta.text;
      else if (event.delta.type === 'input_json_delta') block.json += event.delta.partial_json;
    } else if (event.type === 'content_block_stop') continue;
    else (blocks.length ? tail : head).push(event);
  }
  return { head, tail, blocks: blocks.filter(Boolean) };
}

function emit({ head, tail, blocks }) {
  const events = [...head];
  blocks.forEach((block, index) => {
    events.push({ type: 'content_block_start', index, content_block: block.start });
    if (block.start.type === 'text') {
      for (const piece of block.text.match(/.{1,6}/gsu) || []) events.push({ type: 'content_block_delta', index, delta: { type: 'text_delta', text: piece } });
    } else {
      events.push({ type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: block.json } });
    }
    events.push({ type: 'content_block_stop', index });
  });
  events.push(...tail);
  return events.map(event => `data: ${JSON.stringify(event)}\n\n`).join('');
}

/** Swap the avoided words in a translation reply's strings, for the reply's language. */
function followInTranslation(text, prefs, locale) {
  const apply = prefs.filter(p => !p.locale || !locale || locale.startsWith(p.locale) || p.locale.startsWith(locale));
  if (!apply.length) return text;
  try {
    const reply = JSON.parse(text);
    for (const row of reply.translations || []) {
      if (typeof row.text === 'string') row.text = apply.reduce((out, p) => out.split(p.avoid).join(p.prefer), row.text);
    }
    return JSON.stringify(reply);
  } catch {
    return text;
  }
}

/* The screen the demo builds (demo.js furnishScreen) is TikTok Shop's add-card page. The preview's scripted translations
   do not know its lines, so their Japanese and Arabic are here: the shipped translations, except 「マスターカード」, the
   transliteration the designer changes back to MasterCard in step 2 (what the shipped page says). */
const PCI = 'PCI-DSS security certified and verified by MasterCard SecureCode and VISA.';
const AUTOPAY = 'Autopay is now on. Future payments will be automatically charged to this payment method.';
const SCREEN_LINES = {
  ja: {
    'Add credit card': 'クレジットカードを追加', 'Card number': 'カード番号', 'Expiration date': '有効期限', 'Security code': 'セキュリティコード',
    'Name on card': 'カード名義', 'Full name': '氏名', 'Link now': '登録する',
    [PCI]: 'PCI-DSSに準拠したセキュリティ認定を受け、マスターカード SecureCodeおよびVISAによって検証されています。',
    [AUTOPAY]: '自動支払いが有効になりました。今後のお支払いは、この支払い方法から自動的に引き落とされます。',
  },
  ar: {
    'Add credit card': 'إضافة بطاقة ائتمان', 'Card number': 'رقم البطاقة', 'Expiration date': 'تاريخ انتهاء الصلاحية', 'Security code': 'رمز الأمان',
    'Name on card': 'اسم حامل البطاقة', 'Full name': 'الاسم الكامل', 'Link now': 'اربط الآن',
    [PCI]: 'حاصل على شهادة الأمان PCI-DSS وتم التحقق منه بواسطة MasterCard SecureCode وVISA.',
    [AUTOPAY]: 'تم تفعيل المدفوعات التلقائية الآن. سيتم خصم المدفوعات المستقبلية تلقائيًا من طريقة الدفع هذه.',
  },
};

/** Translate the furnished lines in a translation reply that left them in English. */
function translateScreenLines(text, locale) {
  const table = SCREEN_LINES[(locale || '').toLowerCase().split('-')[0]];
  if (!table) return text;
  try {
    const reply = JSON.parse(text);
    if (!Array.isArray(reply.translations)) return text;
    for (const row of reply.translations) if (typeof row.text === 'string' && table[row.text]) row.text = table[row.text];
    return JSON.stringify(reply);
  } catch {
    return text;
  }
}

/** The x-api-key header of a request, whatever form its headers take. */
function apiKeyOf(init) {
  const headers = init?.headers;
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get('x-api-key');
  if (Array.isArray(headers)) return headers.find(([name]) => String(name).toLowerCase() === 'x-api-key')?.[1] ?? null;
  const name = Object.keys(headers).find(key => key.toLowerCase() === 'x-api-key');
  return name ? headers[name] : null;
}

/** Wrap the preview's fetch in its own window. `lang()` is the page's language now. */
export function installReplies(win, lang) {
  if (win.__repliesInstalled) return;
  win.__repliesInstalled = true;
  const shim = win.fetch;
  win.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof win.URL ? input.href : input.url;
    if (!url || !url.startsWith('https://api.anthropic.com/')) return shim(input, init);
    // Live mode: a key of the reader's own. The request goes to Anthropic exactly as the plugin built it, past the
    // preview's scripted model (which answers anything sent to Anthropic), through this page's own fetch.
    const key = apiKeyOf(init);
    if (key && key !== 'demo') return fetch(input, init);
    const body = JSON.parse(String(init?.body || '{}'));
    const system = typeof body.system === 'string' ? body.system : (body.system || []).map(b => b.text).join('');
    const response = await shim(input, init);
    const parsed = blocksOf(parse(await response.text()));
    const prefs = preferencesIn(system);
    const english = lang() === 'en';
    const agent = Array.isArray(body.tools) && body.tools.length > 0;
    const firstText = JSON.stringify(body.messages?.[0] ?? '');
    const locale = /Target language: ([A-Za-z-]+)/.exec(firstText)?.[1] ?? null;

    for (const block of parsed.blocks) {
      if (block.start.type === 'text') {
        if (!agent) block.text = translateScreenLines(block.text, locale);
        if (!agent && prefs.length) block.text = followInTranslation(block.text, prefs, locale);
        if (agent) block.text = toScreen(block.text);
        if (agent && english) block.text = toEnglish(block.text);
      } else if (block.start.type === 'tool_use' && block.json) {
        let input = mapStrings(JSON.parse(block.json), toScreen);
        if (block.start.name === 'finish' && input.outcome === 'completed_with_issues') {
          input = { ...input, items: [...(input.items || []), ...(await keptCodeItems(win))] };
        }
        if (block.start.name === 'finish' && prefs.length) {
          const ids = [...new Set([...(input.lessons || []), ...prefs.map(p => p.id)])];
          input = { ...input, lessons: ids, items: [...(input.items || []), { status: 'done', note: LESSON_NOTE.zh }] };
        }
        if (english) input = mapStrings(input, s => (s === LESSON_NOTE.zh ? LESSON_NOTE.en : toEnglish(s)));
        block.json = JSON.stringify(input);
      }
    }

    const bytes = new win.TextEncoder().encode(emit(parsed));
    let offset = 0;
    const stream = new win.ReadableStream({
      async pull(controller) {
        if (offset >= bytes.length) return controller.close();
        await new Promise(resolve => setTimeout(resolve, 18));
        controller.enqueue(bytes.slice(offset, offset + 900));
        offset += 900;
      },
    });
    return new win.Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
}
