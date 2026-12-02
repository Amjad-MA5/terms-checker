// End-to-end check: loads the real extension into headless Chrome, visits the demo pages,
// verifies the banner appears (or doesn't), and saves 1280x800 store screenshots.
//
// Usage: node scripts/e2e.mjs [--screenshots]
// Needs Chrome/Chromium 126+ (uses the DevTools "Extensions.loadUnpacked" command).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findBrowser } from './find-browser.mjs';
import { startServer } from './serve-demo.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const extDir = process.env.EXT_DIR || join(root, 'src');
const shotsDir = join(root, 'store', 'screenshots');
const wantShots = process.argv.includes('--screenshots');
const PORT = 8787;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── minimal DevTools-protocol client over --remote-debugging-pipe ──
class CDP {
  constructor(proc) {
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Set();
    this.out = proc.stdio[3];
    let buf = Buffer.alloc(0);
    proc.stdio[4].on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      let i;
      while ((i = buf.indexOf(0)) !== -1) {
        const msg = JSON.parse(buf.subarray(0, i).toString('utf8'));
        buf = buf.subarray(i + 1);
        if (msg.id && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`));
          else p.resolve(msg.result);
        } else {
          for (const h of this.handlers) h(msg);
        }
      }
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    this.out.write(JSON.stringify(msg) + '\0');
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject, method }));
  }
  on(handler) {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }
}

function walk(node, fn) {
  fn(node);
  for (const c of node.children || []) walk(c, fn);
  for (const s of node.shadowRoots || []) walk(s, fn);
}

async function bannerInfo(cdp, sessionId) {
  const { root: doc } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true }, sessionId);
  let host = null;
  walk(doc, (n) => {
    if (n.nodeName === 'TCRF-RED-FLAGGER') host = n;
  });
  if (!host) return null;
  const texts = [];
  let detailsBtn = null;
  let showMeBtn = null;
  let minimizeBtn = null;
  walk(host, (n) => {
    if (n.nodeName === 'STYLE') n.children = [];
    if (n.nodeType === 3 && n.nodeValue.trim()) texts.push(n.nodeValue.trim());
    const attrs = n.attributes || [];
    if (n.nodeName === 'BUTTON' && attrs.includes('aria-expanded')) detailsBtn = n;
    if (n.nodeName === 'BUTTON' && attrs.includes('Minimise')) minimizeBtn = n;
    if (n.nodeName === 'BUTTON' && !showMeBtn && (n.children || []).some((c) => c.nodeValue === 'Show me')) showMeBtn = n;
  });
  return { text: texts.join(' | '), detailsBtn, showMeBtn, minimizeBtn };
}

async function click(cdp, sessionId, node) {
  await cdp.send('DOM.scrollIntoViewIfNeeded', { backendNodeId: node.backendNodeId }, sessionId).catch(() => {});
  await sleep(150);
  const { model } = await cdp.send('DOM.getBoxModel', { backendNodeId: node.backendNodeId }, sessionId);
  const q = model.content;
  const x = (q[0] + q[4]) / 2;
  const y = (q[1] + q[5]) / 2;
  for (const type of ['mousePressed', 'mouseReleased']) {
    await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }, sessionId);
  }
}

async function openPage(cdp, url, scheme = 'light') {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const errors = [];
  cdp.on((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  });
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] }, sessionId);
  await cdp.send('Page.navigate', { url }, sessionId);
  return { targetId, sessionId, errors };
}

async function screenshot(cdp, sessionId, name) {
  if (!wantShots) return;
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
  mkdirSync(shotsDir, { recursive: true });
  writeFileSync(join(shotsDir, name), Buffer.from(data, 'base64'));
  console.log(`  saved store/screenshots/${name}`);
}

async function waitFor(fn, timeout = 8000) {
  const start = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - start > timeout) return v;
    await sleep(250);
  }
}

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `\n      ${detail}` : ''}`);
}

const server = await startServer(PORT);
const profile = mkdtempSync(join(tmpdir(), 'tcrf-e2e-'));
const chrome = spawn(
  findBrowser(),
  [
    '--headless=new',
    '--remote-debugging-pipe',
    '--enable-unsafe-extension-debugging',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--hide-scrollbars',
    '--window-size=1280,800',
    `--user-data-dir=${profile}`,
    'about:blank'
  ],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] }
);

try {
  const cdp = new CDP(chrome);
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: extDir });
  console.log(`Loaded extension ${id}`);
  await sleep(800);
  const base = `http://localhost:${PORT}`;

  // 1. Signup page: banner with red flags from the page AND the linked Terms/Privacy pages.
  {
    const { sessionId, errors } = await openPage(cdp, `${base}/signup.html`);
    const info = await waitFor(async () => {
      const b = await bannerInfo(cdp, sessionId);
      return b && /red flags? before you sign up/.test(b.text) && !/Reading the/.test(b.text) ? b : null;
    }, 10000);
    check('signup: banner appears', !!info, info ? info.text.slice(0, 300) : 'no banner');
    check('signup: chips are capped with "+N more"', !!info && /\+\d+ more/.test(info.text));
    check('signup: no script errors', errors.length === 0, errors.join('\n'));
    await screenshot(cdp, sessionId, '1-signup-banner.png');
    if (info && info.detailsBtn) {
      await click(cdp, sessionId, info.detailsBtn);
      await sleep(500);
      const open = await bannerInfo(cdp, sessionId);
      const titles = [
        'You’ll be charged again automatically',
        'Your free trial turns into a paid plan',
        'You give up your right to go to court',
        'You can’t join a class action',
        'They may sell your personal information',
        'A box has already been ticked for you',
        'Your data may be used to train AI'
      ];
      const missing = titles.filter((t) => !open || !open.text.includes(t));
      check('signup: details list the expected findings', missing.length === 0, missing.length ? `missing: ${missing.join(', ')}` : '');
      check('signup: details show tips, quotes and sources', !!open && /What you can do/.test(open.text) && /Checked:/.test(open.text) && /From the/.test(open.text));
      check(
        'signup: meaning-based match from the background model shows as a possible issue',
        !!open && /Possible issues/.test(open.text) && /You’re agreeing to marketing messages/.test(open.text) && /Similar meaning/.test(open.text),
        open ? (open.text.match(/Possible issues.{0,200}/) || ['(no "Possible issues" section)'])[0] : ''
      );
      await screenshot(cdp, sessionId, '2-signup-details.png');

      // Design review capture (not a store asset): the "possible issue" styling.
      if (wantShots) {
        const { root: doc } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true }, sessionId);
        let target = null;
        walk(doc, (n) => {
          if ((n.attributes || []).includes('f-marketing-consent')) target = n;
        });
        if (target) {
          await cdp.send('DOM.scrollIntoViewIfNeeded', { backendNodeId: target.backendNodeId }, sessionId);
          await sleep(300);
          const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
          mkdirSync(join(root, 'dist', 'review'), { recursive: true });
          writeFileSync(join(root, 'dist', 'review', 'possible-issue.png'), Buffer.from(data, 'base64'));
        }
      }

      // "Show me" scrolls to and outlines the sentence on the page.
      if (open && open.showMeBtn) {
        await click(cdp, sessionId, open.showMeBtn);
        await sleep(400);
        const { result } = await cdp.send(
          'Runtime.evaluate',
          { expression: `[...document.querySelectorAll('*')].some(e => e.style.outline.includes('solid'))`, returnByValue: true },
          sessionId
        );
        check('signup: "Show me" highlights the text on the page', result.value === true);
      }

      // Minimise turns the banner into a small pill.
      const now = await bannerInfo(cdp, sessionId);
      if (now && now.minimizeBtn) {
        await click(cdp, sessionId, now.minimizeBtn);
        await sleep(300);
        const pill = await bannerInfo(cdp, sessionId);
        check('signup: minimise shows a compact pill', !!pill && /^\d+ red flags?$/.test(pill.text), pill ? pill.text : '');
      }
    }
  }

  // 2. Checkout page: card fields + pre-ticked add-on + fees.
  {
    const { sessionId, errors } = await openPage(cdp, `${base}/checkout.html`, 'dark'); // dark OS theme: banner must stay light
    const info = await waitFor(async () => {
      const b = await bannerInfo(cdp, sessionId);
      return b && /before you pay/.test(b.text) && !/Reading the/.test(b.text) ? b : null;
    }, 10000);
    check('checkout: banner appears', !!info, info ? info.text.slice(0, 300) : 'no banner');
    const expect = ['Pre-ticked box', 'Extra fees', 'No court (arbitration)', 'No refunds', 'Doesn’t sell your data'];
    const missing = expect.filter((c) => !info || !info.text.includes(c));
    check('checkout: expected chips present', missing.length === 0, missing.length ? `missing: ${missing.join(', ')}` : '');
    check('checkout: "Same as shipping address" box is not flagged', !!info && !/Same as shipping/.test(info.text));
    check('checkout: no script errors', errors.length === 0, errors.join('\n'));
    if (info && info.detailsBtn) {
      await click(cdp, sessionId, info.detailsBtn);
      await sleep(500);
    }
    await screenshot(cdp, sessionId, '3-checkout-details.png');
  }

  // 3. A harmless signup page and a login page: no banner.
  for (const page of ['clean-signup.html', 'login.html']) {
    const { sessionId, errors } = await openPage(cdp, `${base}/${page}`);
    await sleep(4000);
    const info = await bannerInfo(cdp, sessionId);
    check(`${page}: no banner`, !info, info ? info.text.slice(0, 200) : '');
    check(`${page}: no script errors`, errors.length === 0, errors.join('\n'));
  }

  // 4. Welcome / settings page renders.
  {
    const { sessionId, errors } = await openPage(cdp, `chrome-extension://${id}/options/options.html?welcome=1`);
    await sleep(2500);
    const { result } = await cdp.send(
      'Runtime.evaluate',
      {
        expression: `[document.body.dataset.mode, document.querySelectorAll('.rule').length, !!document.querySelector('#demo-stage tcrf-red-flagger')].join(':')`,
        returnByValue: true
      },
      sessionId
    );
    const [mode, rules, demo] = String(result.value).split(':');
    check('welcome: page in welcome mode with every rule listed', mode === 'welcome' && Number(rules) >= 25, result.value);
    check('welcome: live demo banner renders in the frame', demo === 'true', result.value);
    const banner = await bannerInfo(cdp, sessionId);
    check('welcome: demo banner shows real findings', !!banner && /4 red flags before you sign up/.test(banner.text), banner ? banner.text.slice(0, 160) : '');
    check('welcome: no script errors', errors.length === 0, errors.join('\n'));
    await screenshot(cdp, sessionId, '4-welcome.png');
    if (banner && banner.detailsBtn) {
      await click(cdp, sessionId, banner.detailsBtn);
      await sleep(600);
      if (wantShots) await screenshot(cdp, sessionId, '5-welcome-demo-open.png');
    }
    // Full-page capture for design review (not a store asset): dist/review/welcome-full.png
    if (wantShots) {
      await cdp.send('Runtime.evaluate', { expression: `document.querySelectorAll('.reveal').forEach(e => e.classList.add('in'))` }, sessionId);
      await sleep(900);
      const { cssContentSize } = await cdp.send('Page.getLayoutMetrics', {}, sessionId);
      const { data } = await cdp.send(
        'Page.captureScreenshot',
        { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1280, height: Math.ceil(cssContentSize.height), scale: 1 } },
        sessionId
      );
      mkdirSync(join(root, 'dist', 'review'), { recursive: true });
      writeFileSync(join(root, 'dist', 'review', 'welcome-full.png'), Buffer.from(data, 'base64'));
    }
  }
  {
    const { sessionId, errors } = await openPage(cdp, `chrome-extension://${id}/options/options.html`);
    await sleep(1200);
    const { result } = await cdp.send(
      'Runtime.evaluate',
      { expression: `document.body.dataset.mode + ':' + getComputedStyle(document.querySelector('.hero')).display`, returnByValue: true },
      sessionId
    );
    check('settings: opens straight to settings (no hero)', result.value === 'settings:none', result.value);
    check('settings: no script errors', errors.length === 0, errors.join('\n'));
    await screenshot(cdp, sessionId, '6-settings.png');
  }

  // Store promo tile (440x280), rendered from assets/promo-tile.html.
  if (wantShots) {
    const { sessionId } = await openPage(cdp, pathToFileURL(join(root, 'assets', 'promo-tile.html')).href);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 440, height: 280, deviceScaleFactor: 1, mobile: false }, sessionId);
    await sleep(800);
    await screenshot(cdp, sessionId, 'promo-tile-440x280.png');
  }

  // 5. Popup renders (opened as a page; it reports on itself, which is fine for a smoke test).
  {
    const { sessionId, errors } = await openPage(cdp, `chrome-extension://${id}/popup/popup.html`);
    await sleep(800);
    const { result } = await cdp.send('Runtime.evaluate', { expression: `document.getElementById('status').innerText`, returnByValue: true }, sessionId);
    check('popup: renders a status', /Nothing to check here/.test(result.value), result.value);
    check('popup: no script errors', errors.length === 0, errors.join('\n'));
  }
} catch (e) {
  check('e2e run', false, e.stack || String(e));
} finally {
  chrome.kill();
  server.close();
  await sleep(500);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    /* Chrome may still hold files on Windows */
  }
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
