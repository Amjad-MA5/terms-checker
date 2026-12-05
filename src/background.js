/*
 * Background worker.
 *  - Downloads the Terms / Privacy pages a signup or checkout form links to, so the
 *    content script can read them (content scripts can't fetch other sites directly).
 *    Requests are sent WITHOUT cookies and go only to the website that published the link.
 *  - Sets the toolbar badge.
 *  - Opens the welcome page on first install and tidies the local cache.
 * Nothing is ever sent to any server run by this extension. There isn't one.
 */
'use strict';

// Chrome runs this as a service worker and loads the helpers here; Firefox lists them in the
// manifest's background.scripts instead (see scripts/build.mjs).
if (typeof importScripts === 'function') {
  importScripts('shared/vectors.js', 'content/rules.js', 'content/examples.js');
}

const MAX_BYTES = 3 * 1024 * 1024;
const TIMEOUT_MS = 10000;
const CACHE_MAX_AGE = 3 * 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 80;
const SEEN_MAX_AGE = 30 * 24 * 60 * 60 * 1000; // matches SEEN_TTL in content.js and the promise in PRIVACY.md

const BADGE_COLORS = { high: '#D92D20', medium: '#DC6803', low: '#667085', none: '#079455' };

function isPrivateHost(hostname) {
  const h = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80')) return h.includes(':');
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

function charsetOf(contentType) {
  const m = /charset\s*=\s*"?([\w.:-]+)/i.exec(contentType || '');
  return m ? m[1] : 'utf-8';
}

async function readCapped(response, contentType) {
  let decoder;
  try {
    decoder = new TextDecoder(charsetOf(contentType));
  } catch (e) {
    decoder = new TextDecoder('utf-8');
  }
  if (!response.body) return (await response.text()).slice(0, MAX_BYTES);
  const reader = response.body.getReader();
  let out = '';
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    out += decoder.decode(value, { stream: true });
    if (total >= MAX_BYTES) {
      reader.cancel().catch(() => {});
      break;
    }
  }
  return out + decoder.decode();
}

async function fetchDocument(rawUrl, senderUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch (e) {
    return { ok: false, error: 'bad-url' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, error: 'bad-url' };

  // Never let a web page use us to poke at the user's local network,
  // unless the page itself is on that network (e.g. local testing).
  let senderHost = '';
  try {
    senderHost = new URL(senderUrl).hostname;
  } catch (e) {
    /* ignore */
  }
  if (isPrivateHost(url.hostname) && !isPrivateHost(senderHost)) return { ok: false, error: 'blocked' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url.href, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'follow',
      cache: 'default',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
      headers: { Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5' }
    });
    if (!res.ok) return { ok: false, error: `http-${res.status}` };
    const contentType = res.headers.get('content-type') || 'text/html';
    if (!/text\/html|application\/xhtml|text\/plain/i.test(contentType)) return { ok: false, error: 'unsupported-type' };
    const html = await readCapped(res, contentType);
    return { ok: true, html, contentType, finalUrl: res.url };
  } catch (e) {
    return { ok: false, error: e && e.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

function setBadge(tabId, count, level) {
  if (tabId == null || tabId < 0) return;
  // Badges are a toolbar feature; skip quietly anywhere the API is missing (e.g. some mobile builds).
  if (!chrome.action || !chrome.action.setBadgeText) return;
  // A number for red flags; a green tick when we checked and found only common boilerplate or nothing.
  const text = level === 'clear' ? '' : count > 0 ? String(count) : '✓';
  chrome.action.setBadgeText({ tabId, text }).catch(() => {});
  if (text) {
    const color = count > 0 ? BADGE_COLORS[level] || BADGE_COLORS.low : BADGE_COLORS.none;
    if (chrome.action.setBadgeBackgroundColor) chrome.action.setBadgeBackgroundColor({ tabId, color }).catch(() => {});
    if (chrome.action.setBadgeTextColor) chrome.action.setBadgeTextColor({ tabId, color: '#FFFFFF' }).catch(() => {});
  }
}

// ───────────── Meaning-based matching (one copy of the model, shared by all tabs) ─────────────

let enginePromise = null;
function getEngine() {
  if (!enginePromise) {
    enginePromise = (async () => {
      const [buffer, vocab] = await Promise.all([
        fetch(chrome.runtime.getURL('model/vectors.bin')).then((r) => r.arrayBuffer()),
        fetch(chrome.runtime.getURL('model/vocab.txt')).then((r) => r.text())
      ]);
      const model = TCRF.vectors.loadModel(buffer, vocab);
      return TCRF.vectors.buildIndex(model, TCRF.RULES, TCRF.NEUTRAL_EXAMPLES);
    })().catch((e) => {
      enginePromise = null; // try again next time
      throw e;
    });
  }
  return enginePromise;
}

async function semanticMatch(sentences) {
  const list = (Array.isArray(sentences) ? sentences : []).slice(0, 8000).map((s) => String(s).slice(0, 2000));
  try {
    const index = await getEngine();
    return { ok: true, matches: TCRF.vectors.scan(index, list) };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || sender.id !== chrome.runtime.id) return;
  if (msg.type === 'tcrf:fetch') {
    fetchDocument(msg.url, sender.url || (sender.tab && sender.tab.url)).then(sendResponse);
    return true; // async response
  }
  if (msg.type === 'tcrf:semantic') {
    semanticMatch(msg.sentences).then(sendResponse);
    return true;
  }
  if (msg.type === 'tcrf:badge') {
    setBadge(sender.tab && sender.tab.id, Number(msg.count) || 0, String(msg.level || 'clear'));
  }
});

async function pruneCache() {
  try {
    const all = await chrome.storage.local.get(null);
    const docs = Object.entries(all).filter(([k]) => k.startsWith('dc:'));
    const now = Date.now();
    const stale = docs.filter(([, v]) => !v || !v.ts || now - v.ts > CACHE_MAX_AGE).map(([k]) => k);
    const fresh = docs.filter(([k]) => !stale.includes(k)).sort((a, b) => b[1].ts - a[1].ts);
    const overflow = fresh.slice(CACHE_MAX_ENTRIES).map(([k]) => k);
    if (stale.length || overflow.length) await chrome.storage.local.remove([...stale, ...overflow]);
    // Sites where a banner was shown: forget them after 30 days, even if no new banner appears.
    if (all.seen && typeof all.seen === 'object') {
      const kept = Object.entries(all.seen).filter(([, v]) => v && now - v.ts < SEEN_MAX_AGE);
      if (kept.length !== Object.keys(all.seen).length) await chrome.storage.local.set({ seen: Object.fromEntries(kept) });
    }
  } catch (e) {
    /* ignore */
  }
}

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html?welcome=1') });
  }
  pruneCache();
});

chrome.runtime.onStartup.addListener(pruneCache);
