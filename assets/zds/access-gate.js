/* Access gate for the Agentic Commerce case study (/all-projects/agentic-commerce/, TikTok work with unpublished content)
   and, once published, the creator-payout case study (/all-projects/creator-payout/; a draft for now, gated only in the
   dev preview). Robot Lab (/lab/) was gated here until 2026-10-31, the design system (/design-system/) until 2026-12-12;
   both are open.

   The password is checked and the page opened by the access vault (gate/vault.js, loaded before this script): the built
   page carries its content sealed with AES-256-GCM under a key made from the password, so nothing behind the gate is in
   the public files in readable form. This script is the gate's face: the popover, its keys and where it sends you. It
   looks like assets/js/tiktok-gate.js (same popover classes; one key per visit opens every locked page).

   Two modes, one script (served as /assets/zds/access-gate.js, classic `defer` script, no imports):
   - Launcher (portfolio pages): a capture-phase click listener on document intercepts left clicks on same-origin links
     to a gated destination (including links inside the React island) and opens a resume-style popover for that
     destination. Correct password → the vault keeps the key → navigate to the clicked href. Esc / backdrop dismiss.
   - Standalone (a gated destination's own page): the build writes the gate markup into the page and a tiny head
     script that locks the page unless the visit has a key. A destination enters one of two ways (`entry`):
     · 'locked' (Agentic Commerce): <html class="access-locked">, CSS hides the page, the popover is open from the start;
       Esc / backdrop leave the page (back to the referrer on this site, otherwise home). The right password opens the
       sealed page in place and runs its held scripts (gate/vault.js).
     · 'scroll' (no destination uses it now; Robot Lab did): the TikTok case study's rule. The first screen is free to see and use; what follows (`after`
       and below) is blurred and inert under <html class="access-scroll-locked">; the popover opens on the way down
       (400px before that part) and closes again above it; Esc / backdrop scroll back to the top. Launcher links to
       such a destination are not intercepted: the visitor goes straight in.

   The pure helpers are exposed on globalThis.ZijiezAccessGate so Node tests and the build use the same code. */
(() => {
  const LANGUAGE_KEY = 'zijiez-language';

  const SHARED = Object.freeze({
    label: { en: 'Access password', zh: '访问密码' },
    contact: { en: 'Contact Zijie', zh: '联系周子杰' },
    email: { en: 'Email Zijie', zh: '给周子杰发邮件' },
    checking: { en: 'Checking access…', zh: '正在验证…' },
    wrong: { en: 'That password does not match. Please try again.', zh: '密码不正确，请重试。' },
    unsupported: { en: 'This browser cannot verify the password securely.', zh: '当前浏览器无法安全验证密码。' },
  });

  const DESTINATIONS = Object.freeze([
    Object.freeze({
      id: 'agentic-commerce',
      path: '/all-projects/agentic-commerce/',
      entry: 'locked',
      copy: Object.freeze({
        pill: { en: 'TikTok project', zh: 'TikTok 项目' },
        title: { en: 'TikTok AI Agentic Commerce', zh: 'TikTok AI Agentic Commerce 案例' },
        body: {
          en: 'A TikTok case study with unpublished content. Enter the access password to continue.',
          zh: 'TikTok 项目案例，包含未公开内容。请输入访问密码继续。',
        },
        unlock: { en: 'Open the case study', zh: '打开案例' },
      }),
    }),
    // Creator payouts to TikTok Pay: still a draft (private/creator-payout/, gated in the dev preview by
    // tools/serve-portfolio.tsx); `path` is where it goes when published, locked as a whole like Agentic Commerce.
    Object.freeze({
      id: 'creator-payout',
      path: '/all-projects/creator-payout/',
      entry: 'locked',
      copy: Object.freeze({
        pill: { en: 'TikTok project', zh: 'TikTok 项目' },
        title: { en: 'Creator Payouts to TikTok Pay', zh: '达人提现到 TikTok Pay 案例' },
        body: {
          en: 'A TikTok case study with unpublished content. Enter the access password to continue.',
          zh: 'TikTok 项目案例，包含未公开内容。请输入访问密码继续。',
        },
        unlock: { en: 'Open the case study', zh: '打开案例' },
      }),
    }),
  ]);

  const LOCK_ICON = '<svg class="ico" width="14" height="14" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false"><path d="M216,96V208a8,8,0,0,1-8,8H48a8,8,0,0,1-8-8V96a8,8,0,0,1,8-8H208A8,8,0,0,1,216,96Z" opacity="0.2"/><path d="M208,80H176V56a48,48,0,0,0-96,0V80H48A16,16,0,0,0,32,96V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V96A16,16,0,0,0,208,80ZM96,56a32,32,0,0,1,64,0V80H96ZM208,208H48V96H208V208Zm-68-56a12,12,0,1,1-12-12A12,12,0,0,1,140,152Z"/></svg>';

  /* ---------- pure helpers ---------- */

  const destinationById = id => DESTINATIONS.find(item => item.id === id) || null;

  /** The gated destination an href points to on `origin`, or null. Same origin only; `/lab` and `/lab/…` both match. */
  function matchDestination(href, base) {
    let url;
    try { url = new URL(href, base); } catch { return null; }
    let origin;
    try { origin = new URL(base).origin; } catch { return null; }
    if (url.origin !== origin) return null;
    for (const item of DESTINATIONS) {
      const bare = item.path.slice(0, -1);
      if (url.pathname === bare || url.pathname.startsWith(item.path)) return item;
    }
    return null;
  }

  /** The site's language rule (i18n-boot.js): stored choice first, otherwise Chinese if any browser language is zh. */
  function pickLocale(stored, languages) {
    if (stored === 'en' || stored === 'zh') return stored;
    return (languages || []).some(language => /^zh(?:-|$)/i.test(String(language))) ? 'zh' : 'en';
  }

  /** Where Esc / backdrop go from a standalone gate: back to the referring page on this site, otherwise home. */
  function exitTarget(referrer, here) {
    let from = null;
    try { from = referrer ? new URL(referrer) : null; } catch { from = null; }
    const current = new URL(here);
    if (from && from.origin === current.origin && from.pathname !== current.pathname) return 'back';
    return new URL('/', current).href;
  }

  const escapeHtml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  /** The site's dual-span pattern (.i18n-inline--en / --zh): both languages in the markup, CSS shows one. */
  const bilingual = copy => `<span class="i18n-inline i18n-inline--en" data-i18n-ignore>${escapeHtml(copy.en)}</span>`
    + `<span class="i18n-inline i18n-inline--zh" lang="zh-CN" data-i18n-ignore>${escapeHtml(copy.zh)}</span>`;

  /** The class the head script puts on <html> while a standalone destination is locked. */
  const lockClass = item => (item.entry === 'scroll' ? 'access-scroll-locked' : 'access-locked');

  /** The popover, in the resume gate's markup and classes. A standalone 'locked' gate starts open and owns the page; a
      standalone 'scroll' gate starts closed and opens on the way down. */
  function renderGate(id, { standalone = false } = {}) {
    const item = destinationById(id);
    if (!item) throw new Error(`Unknown gated destination: ${id}`);
    const base = `access-gate-${item.id}`;
    const { copy } = item;
    const unlock = bilingual(copy.unlock);
    const open = standalone && item.entry !== 'scroll';
    return [
      `<section id="${base}" class="tiktok-gate-wrap access-gate${standalone ? ' access-gate--standalone' : ''}" data-zds-gate="${item.id}" data-entry="${item.entry}" data-i18n-ignore${standalone ? '' : ' hidden'}>`,
      `<div class="tiktok-gate-popover" data-open="${open ? 'true' : 'false'}">`,
      '<div class="wrap">',
      `<div class="tiktok-gate panel" role="dialog" aria-modal="true" aria-labelledby="${base}-title">`,
      '<div class="tiktok-gate__intro">',
      `<span class="pill">${LOCK_ICON}${bilingual(copy.pill)}</span>`,
      `<h2 id="${base}-title">${bilingual(copy.title)}</h2>`,
      `<p>${bilingual(copy.body)}</p>`,
      `<div class="tiktok-gate__contact" role="group" aria-label="${escapeHtml(SHARED.contact.en)}">`,
      `<a href="mailto:zijiezhou00@gmail.com" aria-label="${escapeHtml(SHARED.email.en)}">zijiezhou00@gmail.com</a>`,
      '<a href="https://www.linkedin.com/in/zijiezhou000111/" target="_blank" rel="noopener" aria-label="LinkedIn">LinkedIn <span aria-hidden="true">↗</span></a>',
      '</div>',
      '</div>',
      '<form class="tiktok-gate__form">',
      `<label for="${base}-password">${bilingual(SHARED.label)}</label>`,
      '<div class="tiktok-gate__controls">',
      `<input id="${base}-password" name="password" type="password" autocomplete="current-password" required>`,
      `<button class="btn btn--blue" type="submit"><span class="roll"><span class="roll__in">${unlock}</span><span class="roll__in" aria-hidden="true">${unlock}</span></span></button>`,
      '</div>',
      '<p class="tiktok-gate__status" data-access-status role="status" aria-live="polite"></p>',
      '</form>',
      '</div>',
      '</div>',
      '</div>',
      '</section>',
    ].join('');
  }

  const api = Object.freeze({
    LANGUAGE_KEY, DESTINATIONS, SHARED,
    destinationById, matchDestination, pickLocale, exitTarget, renderGate, lockClass,
  });
  globalThis.ZijiezAccessGate = api;

  /* ---------- browser ---------- */
  if (typeof window === 'undefined' || typeof document === 'undefined' || window.__zijiezAccessGateBooted) return;
  window.__zijiezAccessGateBooted = true;

  /** The access vault (gate/vault.js): holds the key, tests passwords, opens sealed pages. */
  const vault = () => {
    if (!globalThis.ZijiezVault) throw new Error('The access vault is not loaded.');
    return globalThis.ZijiezVault;
  };
  const unlocked = () => Boolean(globalThis.ZijiezVault && globalThis.ZijiezVault.hasKey());
  const currentLocale = gate => {
    if (gate && gate.classList.contains('access-gate--standalone')) return document.documentElement.dataset.accessLocale === 'zh' ? 'zh' : 'en';
    return document.documentElement.dataset.locale === 'zh' ? 'zh' : 'en';
  };
  const say = (gate, copy) => copy[currentLocale(gate)] || copy.en;

  let active = null; // { gate, item, href, trigger, standalone, scroll }
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isOpen = gate => gate.querySelector('.tiktok-gate-popover').dataset.open === 'true';

  const focusables = gate => [...gate.querySelectorAll('.tiktok-gate a[href], .tiktok-gate input, .tiktok-gate button')]
    .filter(node => !node.disabled && node.offsetParent !== null);

  function wire(gate) {
    if (gate.dataset.zdsGateReady) return;
    gate.dataset.zdsGateReady = 'true';
    const popover = gate.querySelector('.tiktok-gate-popover');
    const form = gate.querySelector('form');
    const input = form.querySelector('input[name="password"]');
    const status = gate.querySelector('[data-access-status]');

    popover.addEventListener('click', event => {
      if (event.target instanceof Element && event.target.closest('.tiktok-gate')) return;
      dismiss();
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const value = input.value.trim();
      if (!value || form.dataset.busy === 'true' || !active) return;
      form.dataset.busy = 'true';
      status.dataset.state = 'loading';
      status.textContent = say(gate, SHARED.checking);
      try {
        const key = await vault().unlock(value);
        if (!key) {
          status.dataset.state = 'error';
          status.textContent = say(gate, SHARED.wrong);
          input.select();
          return;
        }
        status.dataset.state = '';
        status.textContent = '';
        await unlock(key);
      } catch {
        status.dataset.state = 'error';
        status.textContent = say(gate, SHARED.unsupported);
      } finally {
        form.dataset.busy = 'false';
      }
    });
  }

  function open(item, { href, trigger }) {
    let gate = document.getElementById(`access-gate-${item.id}`);
    if (!gate) {
      document.body.insertAdjacentHTML('beforeend', renderGate(item.id));
      gate = document.getElementById(`access-gate-${item.id}`);
    }
    wire(gate);
    active = { gate, item, href, trigger, standalone: false };
    const status = gate.querySelector('[data-access-status]');
    status.textContent = '';
    status.dataset.state = '';
    gate.hidden = false;
    // Next frame, so the popover's opacity/transform transition runs from its closed state.
    requestAnimationFrame(() => {
      gate.querySelector('.tiktok-gate-popover').dataset.open = 'true';
      gate.querySelector('input[name="password"]').focus({ preventScroll: true });
    });
  }

  function dismiss() {
    if (!active) return;
    const { gate, trigger, standalone, scroll } = active;
    if (scroll) {
      // Back to the free first screen; the popover closes on the way up.
      window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
      return;
    }
    if (standalone) {
      const target = exitTarget(document.referrer, location.href);
      if (target === 'back') history.back(); else location.assign(target);
      return;
    }
    gate.querySelector('.tiktok-gate-popover').dataset.open = 'false';
    gate.hidden = true;
    active = null;
    if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
  }

  /** Past the gate: a launcher goes to its destination; a standalone page opens its sealed content (none in the dev
      preview, where the content is in the page), shows itself and only then runs the scripts the build held for it. */
  async function unlock(key) {
    if (!active) return;
    const { gate, item, href, standalone } = active;
    if (!standalone) {
      location.assign(href);
      return;
    }
    if (key) await vault().openPage(key);
    active = null;
    gate.remove();
    document.documentElement.classList.remove(lockClass(item));
    if (item.gated) for (const part of document.querySelectorAll(item.gated)) part.inert = false;
    window.removeEventListener('scroll', follow);
    window.removeEventListener('resize', follow);
    if (globalThis.ZijiezVault) await globalThis.ZijiezVault.release();
    document.dispatchEvent(new CustomEvent('access-unlocked', { detail: { target: item.id } }));
  }

  /* A 'scroll' destination: open the popover 400px before its gated part, close it again 600px above (tiktok-gate.js). The
     gated part is drawn by the app after this script, so it is looked up each time; until it exists, the first screen ends
     at the window's height. */
  function follow() {
    if (!active || !active.scroll) return;
    const { gate, item } = active;
    const first = document.querySelector(item.after);
    for (const part of document.querySelectorAll(item.gated)) part.inert = true;
    const top = first ? Math.round(first.getBoundingClientRect().top + window.scrollY) : window.innerHeight;
    const y = window.scrollY;
    const popover = gate.querySelector('.tiktok-gate-popover');
    const wasOpen = popover.dataset.open === 'true';
    const show = wasOpen ? y >= top - 600 : y >= top - 400;
    popover.dataset.open = String(show);
    if (show && !wasOpen) {
      const status = gate.querySelector('[data-access-status]');
      status.textContent = '';
      status.dataset.state = '';
      gate.querySelector('input[name="password"]').focus({ preventScroll: true });
    }
  }

  document.addEventListener('keydown', event => {
    if (!active || active.gate.hidden || !isOpen(active.gate)) return;
    if (event.key === 'Escape') { event.preventDefault(); dismiss(); return; }
    if (event.key !== 'Tab') return;
    const items = focusables(active.gate);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const inside = active.gate.contains(document.activeElement);
    if (event.shiftKey && (document.activeElement === first || !inside)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || !inside)) { event.preventDefault(); first.focus(); }
  }, true);

  // Standalone page: the gate is already in the markup.
  const standalone = document.querySelector('.access-gate--standalone[data-zds-gate]');
  if (standalone) {
    const item = destinationById(standalone.dataset.zdsGate);
    if (!item) return;
    wire(standalone);
    // The vault settles the page first: a sealed page the visit's key opened, or (dev preview) a key that still holds.
    const settled = globalThis.ZijiezVault
      ? globalThis.ZijiezVault.ready.then(async state => (state.sealed ? state.opened : Boolean(await globalThis.ZijiezVault.storedKey())))
      : Promise.resolve(false);
    settled.catch(() => false).then(open => {
      if (open) {
        if (active && active.gate === standalone) active = null;
        window.removeEventListener('scroll', follow);
        window.removeEventListener('resize', follow);
        standalone.remove();
        document.documentElement.classList.remove(lockClass(item));
        document.dispatchEvent(new CustomEvent('access-unlocked', { detail: { target: item.id } }));
        return;
      }
      document.documentElement.classList.add(lockClass(item));
      if (item.entry !== 'scroll') standalone.querySelector('input[name="password"]').focus({ preventScroll: true });
    });
    if (item.entry === 'scroll') {
      active = { gate: standalone, item, href: location.href, trigger: null, standalone: true, scroll: true };
      window.addEventListener('scroll', follow, { passive: true });
      window.addEventListener('resize', follow, { passive: true });
      window.addEventListener('load', follow);
      follow();
      return;
    }
    active = { gate: standalone, item, href: location.href, trigger: null, standalone: true };
    standalone.querySelector('input[name="password"]').focus({ preventScroll: true });
    return;
  }

  // Launcher: every same-origin link to a gated destination, including ones rendered later (the React island).
  document.addEventListener('click', event => {
    const trigger = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!trigger || trigger.target === '_blank' || trigger.hasAttribute('download')) return;
    if ((event.button != null && event.button !== 0) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const item = matchDestination(trigger.getAttribute('href'), location.href);
    // A 'scroll' destination is entered freely: its own page asks on the way down.
    if (!item || item.entry === 'scroll' || unlocked()) return;
    event.preventDefault();
    event.stopPropagation();
    open(item, { href: new URL(trigger.getAttribute('href'), location.href).href, trigger });
  }, true);

})();
