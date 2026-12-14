/* Access vault, browser side (served as /assets/zds/vault.js, a classic `defer` script in <head>, no imports).

   What is behind the access password is not in the page: the build (src/vault.ts, src/seal.ts) sealed it with
   AES-256-GCM under a key made from the password (PBKDF2-SHA256), and this script opens it.
   - A sealed part is a <script type="application/x-zijiez-vault"> (base64 of iv ‖ ciphertext ‖ tag) inside the element
     it belongs to, after a decoy of the same shape (scrambled text, no media) that the page shows blurred while locked.
     Opening replaces the element's content with the real markup.
   - Files only a sealed part uses (pictures, the resume downloads) are sealed files under /assets/vault/: the opened
     markup names them in data-vault-src (pictures, fetched as they come near the screen) and data-vault-href (downloads,
     fetched on click), each with its type.
   - On a sealed page the build holds the page's own scripts (<script type="text/x-zijiez-held">) so that they run on the
     real content: released at once when the session already has the key (after opening) or, on a page locked in part,
     when it has not; a page locked whole keeps them until the gate opens it (release()).
   - The key, once a password has proved right against the sealed check text, stays in sessionStorage for the visit, so
     every locked page opens without asking again.
   The build writes the access parameters (salt, work factor, sealed check) over the placeholder below; nothing secret.
   Pure parts are exposed on globalThis.ZijiezVault for Node tests. */
(() => {
  const PARAMS = {"v":1,"iterations":600000,"salt":"lsIrQxYqHVD0Fc9KD4qUIg==","check":"Hg00scpjg53WHileTRHwIT2GjH5QvxcCC/JIaCfLPI3oTQiMh3udCUGOMiQ="};
  const SESSION_KEY = 'zijiez-access';
  const CHECK_TEXT = 'zijiez-access/v1';
  const VAULT_TYPE = 'application/x-zijiez-vault';
  const HELD_TYPE = 'text/x-zijiez-held';

  const decode64 = text => {
    const binary = atob(String(text).trim());
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  };
  const encode64 = bytes => {
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  };
  const subtle = () => {
    const value = globalThis.crypto && globalThis.crypto.subtle;
    if (!value || !PARAMS) throw new Error('Secure decryption is unavailable.');
    return value;
  };

  /** PBKDF2-SHA256 → the first 32 of 64 bytes, as the build derives them (src/vault.ts deriveKeys). */
  async function deriveRaw(password, params = PARAMS) {
    const material = await subtle().importKey('raw', new TextEncoder().encode(String(password).normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: decode64(params.salt), iterations: params.iterations }, material, 512);
    return new Uint8Array(bits).slice(0, 32);
  }
  const importKey = raw => subtle().importKey('raw', raw, 'AES-GCM', false, ['decrypt']);

  /** iv ‖ ciphertext ‖ tag → plaintext bytes; rejects on a wrong key or altered bytes. */
  async function open(key, sealed) {
    const bytes = sealed instanceof Uint8Array ? sealed : decode64(sealed);
    return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12)));
  }
  async function verify(key, params = PARAMS) {
    try { return new TextDecoder().decode(await open(key, decode64(params.check))) === CHECK_TEXT; } catch { return false; }
  }

  const storage = {
    get() { try { return sessionStorage.getItem(SESSION_KEY); } catch { return null; } },
    set(value) { try { sessionStorage.setItem(SESSION_KEY, value); } catch { /* private mode: this page only */ } },
    remove() { try { sessionStorage.removeItem(SESSION_KEY); } catch { /* nothing kept */ } },
  };
  let memoryKey = null;

  /** True when this visit already holds a key for the current password's salt (not yet proved; storedKey() proves it). */
  const hasKey = () => Boolean(memoryKey) || Boolean(PARAMS && String(storage.get() || '').startsWith(`${PARAMS.salt}:`));

  async function storedKey() {
    if (memoryKey) return memoryKey;
    const value = storage.get();
    if (!value || !PARAMS) return null;
    const [salt, raw] = value.split(':');
    if (salt === PARAMS.salt && raw) {
      try {
        const key = await importKey(decode64(raw));
        if (await verify(key)) return (memoryKey = key);
      } catch { /* a damaged value: forget it */ }
    }
    storage.remove();
    return null;
  }

  /** The key for a password, kept for the visit; null if the password is wrong. Throws when the browser cannot decrypt. */
  async function unlock(password) {
    const raw = await deriveRaw(password);
    const key = await importKey(raw);
    if (!(await verify(key))) return null;
    storage.set(`${PARAMS.salt}:${encode64(raw)}`);
    return (memoryKey = key);
  }

  /* ---------- the page ---------- */

  const sealedParts = (root = document) => [...root.querySelectorAll(`script[type="${VAULT_TYPE}"]`)];
  const urls = new Map();
  const fetchOpen = (key, href, type) => {
    if (!urls.has(href)) urls.set(href, (async () => {
      const response = await fetch(href);
      if (!response.ok) throw new Error(`${href}: ${response.status}`);
      const plain = await open(key, new Uint8Array(await response.arrayBuffer()));
      return URL.createObjectURL(new Blob([plain], { type: type || 'application/octet-stream' }));
    })());
    return urls.get(href);
  };

  function wireMedia(root, key) {
    const media = [...root.querySelectorAll('[data-vault-src]')];
    const load = element => {
      const href = element.getAttribute('data-vault-src');
      if (!href) return;
      element.removeAttribute('data-vault-src');
      fetchOpen(key, href, element.getAttribute('data-vault-type')).then(url => {
        element.setAttribute('src', url);
        if (element.parentElement && element.parentElement.tagName === 'VIDEO') element.parentElement.load();
      }).catch(() => element.setAttribute('data-vault-error', ''));
    };
    if ('IntersectionObserver' in globalThis) {
      const seen = new IntersectionObserver(entries => entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        seen.unobserve(entry.target);
        load(entry.target);
      }), { rootMargin: '1200px 0px' });
      media.forEach(element => seen.observe(element));
    } else media.forEach(load);

    for (const link of root.querySelectorAll('[data-vault-href]')) {
      link.addEventListener('click', async event => {
        event.preventDefault();
        if (link.dataset.vaultBusy === 'true') return;
        link.dataset.vaultBusy = 'true';
        try {
          const url = await fetchOpen(key, link.getAttribute('data-vault-href'), link.getAttribute('data-vault-type'));
          const save = document.createElement('a');
          save.href = url;
          save.download = link.getAttribute('data-vault-name') || '';
          document.body.append(save);
          save.click();
          save.remove();
        } finally {
          link.dataset.vaultBusy = 'false';
        }
      });
    }
  }

  /** Replaces every sealed part on the page with its opened markup. Returns how many there were. */
  async function openPage(key, root = document) {
    const parts = sealedParts(root);
    const opened = await Promise.all(parts.map(async script => new TextDecoder().decode(await open(key, script.textContent))));
    parts.forEach((script, index) => {
      const host = script.parentElement;
      host.innerHTML = opened[index];
      host.setAttribute('data-vault-open', '');
      wireMedia(host, key);
    });
    return parts.length;
  }

  const isHeld = () => document.querySelector(`script[type="${HELD_TYPE}"]`) !== null;
  let releasing = null;
  /** Runs the held page scripts, one after another in page order, as the page would have. */
  function release() {
    if (!releasing) releasing = (async () => {
      for (const placeholder of [...document.querySelectorAll(`script[type="${HELD_TYPE}"]`)]) {
        const script = document.createElement('script');
        if (placeholder.hasAttribute('data-module')) script.type = 'module';
        script.async = false;
        await new Promise(resolve => {
          script.addEventListener('load', resolve, { once: true });
          script.addEventListener('error', resolve, { once: true });
          script.src = placeholder.getAttribute('data-src');
          placeholder.replaceWith(script);
        });
      }
    })();
    return releasing;
  }

  const api = {
    SESSION_KEY, CHECK_TEXT, VAULT_TYPE, HELD_TYPE,
    get params() { return PARAMS; },
    decode64, encode64, deriveRaw, importKey, open, verify, hasKey, storedKey, unlock, openPage, release, isHeld,
    /** Resolves once the page is settled: { sealed, opened } (sealed: the page has sealed parts; opened: they are open). */
    ready: Promise.resolve({ sealed: false, opened: false }),
  };
  globalThis.ZijiezVault = api;

  if (typeof document === 'undefined' || typeof window === 'undefined' || window.__zijiezVaultBooted) return;
  window.__zijiezVaultBooted = true;
  api.ready = (async () => {
    if (!sealedParts().length) {
      if (isHeld()) await release();
      return { sealed: false, opened: false };
    }
    const key = await storedKey().catch(() => null);
    if (key) {
      try {
        await openPage(key);
        await release();
        return { sealed: true, opened: true };
      } catch { /* sealed for another password: ask */ }
    }
    // Locked in part: the open part of the page runs as usual. Locked whole: nothing runs until the gate opens it.
    if (!document.querySelector('[data-vault="page"]')) await release();
    return { sealed: true, opened: false };
  })();
})();
