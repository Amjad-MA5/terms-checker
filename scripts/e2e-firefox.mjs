// Smoke-tests the Firefox build in a real (headless) Firefox via its built-in Marionette
// protocol — no extra packages. Run `npm run build` first.
// Usage: node scripts/e2e-firefox.mjs        (set FIREFOX_PATH if Firefox isn't found)
import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve-demo.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const extDir = join(root, 'dist', 'firefox');
const outDir = process.env.SHOTS_DIR || join(root, 'dist', 'firefox-screenshots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 8788;
const MARIONETTE_PORT = 2829;

function findFirefox() {
  const c = [
    process.env.FIREFOX_PATH,
    'C:\\Program Files\\Mozilla Firefox\\firefox.exe',
    'C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe',
    '/Applications/Firefox.app/Contents/MacOS/firefox',
    '/usr/bin/firefox'
  ].filter(Boolean);
  const found = c.find((p) => existsSync(p));
  if (!found) throw new Error('Firefox not found. Set FIREFOX_PATH.');
  return found;
}

class Marionette {
  constructor(socket) {
    this.socket = socket;
    this.id = 0;
    this.pending = new Map();
    this.buf = Buffer.alloc(0);
    this.ready = new Promise((resolve) => (this.onHello = resolve));
    socket.on('data', (chunk) => {
      this.buf = Buffer.concat([this.buf, chunk]);
      for (;;) {
        const colon = this.buf.indexOf(':');
        if (colon < 0) return;
        const len = Number(this.buf.subarray(0, colon).toString());
        if (this.buf.length < colon + 1 + len) return;
        const msg = JSON.parse(this.buf.subarray(colon + 1, colon + 1 + len).toString('utf8'));
        this.buf = this.buf.subarray(colon + 1 + len);
        if (!Array.isArray(msg)) this.onHello(msg);
        else {
          const [, id, error, result] = msg;
          const p = this.pending.get(id);
          this.pending.delete(id);
          if (p) error ? p.reject(new Error(`${p.cmd}: ${error.message || JSON.stringify(error)}`)) : p.resolve(result);
        }
      }
    });
  }
  send(cmd, params = {}) {
    const id = ++this.id;
    const body = Buffer.from(JSON.stringify([0, id, cmd, params]), 'utf8');
    this.socket.write(`${body.length}:`);
    this.socket.write(body);
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject, cmd }));
  }
}

async function connect() {
  for (let i = 0; i < 60; i++) {
    try {
      const socket = await new Promise((resolve, reject) => {
        const s = createConnection(MARIONETTE_PORT, '127.0.0.1', () => resolve(s));
        s.once('error', reject);
      });
      const m = new Marionette(socket);
      await m.ready;
      return m;
    } catch {
      await sleep(500);
    }
  }
  throw new Error('Could not connect to Firefox Marionette.');
}

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `\n      ${detail}` : ''}`);
};

if (!existsSync(join(extDir, 'manifest.json'))) {
  console.error('dist/firefox not found — run `npm run build` first.');
  process.exit(1);
}

const server = await startServer(PORT);
const profile = mkdtempSync(join(tmpdir(), 'tcrf-ff-'));
writeFileSync(
  join(profile, 'user.js'),
  [
    `user_pref("marionette.port", ${MARIONETTE_PORT});`,
    'user_pref("browser.shell.checkDefaultBrowser", false);',
    'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
    'user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);',
    'user_pref("browser.startup.homepage_override.mstone", "ignore");',
    'user_pref("extensions.autoDisableScopes", 0);'
  ].join('\n')
);
const ff = spawn(findFirefox(), ['--marionette', '--headless', '--no-remote', '--profile', profile, '--width', '1280', '--height', '800'], {
  stdio: 'ignore',
  // Lets the test read the add-on's internal UUID so it can open an extension page (test profile only).
  env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' }
});

try {
  const m = await connect();
  await m.send('WebDriver:NewSession', { capabilities: { alwaysMatch: { acceptInsecureCerts: true } } });
  const { value: addonId } = await m.send('Addon:Install', { path: extDir, temporary: true });
  console.log(`Installed ${addonId}`);
  await m.send('WebDriver:SetWindowRect', { width: 1280, height: 800 });
  await sleep(1500);

  const visit = async (page) => {
    await m.send('WebDriver:Navigate', { url: `http://localhost:${PORT}/${page}` });
    let present = false;
    for (let i = 0; i < 24 && !present; i++) {
      await sleep(500);
      const { value } = await m.send('WebDriver:ExecuteScript', { script: 'return !!document.querySelector("tcrf-red-flagger")', args: [] });
      present = value;
    }
    return present;
  };
  const shot = async (name) => {
    const { value } = await m.send('WebDriver:TakeScreenshot', { full: false });
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, name), Buffer.from(value, 'base64'));
    console.log(`  saved ${join(outDir, name)}`);
  };

  const hostInfo = async () =>
    (
      await m.send('WebDriver:ExecuteScript', {
        script: `const h = document.querySelector("tcrf-red-flagger");
          if (!h) return null;
          const r = h.getBoundingClientRect();
          return { w: Math.round(r.width), h: Math.round(r.height), style: h.getAttribute("style"), display: getComputedStyle(h).display };`,
        args: []
      })
    ).value;

  check('firefox signup: banner appears', await visit('signup.html'));
  await sleep(2500); // let linked documents finish
  const info = await hostInfo();
  check('firefox signup: banner is visible', !!info && info.h > 40 && info.w > 300, JSON.stringify(info));
  await shot('firefox-signup.png');

  // Open the details panel. The banner's shadow root is closed to the page, but WebDriver can reach it.
  const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf';
  const SHADOW = 'shadow-6066-11e4-a52e-4f735466cecf';
  const ref = (r) => (r.value || r)[ELEMENT];
  const hostEl = ref(await m.send('WebDriver:FindElement', { using: 'css selector', value: 'tcrf-red-flagger' }));
  const shadowRoot = (await m.send('WebDriver:GetShadowRoot', { id: hostEl })).value[SHADOW];
  const inBanner = async (css) => ref(await m.send('WebDriver:FindElementFromShadowRoot', { shadowRoot, using: 'css selector', value: css }));
  await m.send('WebDriver:ElementClick', { id: await inBanner('button[aria-expanded]') });
  await sleep(600);
  const panelText = (await m.send('WebDriver:GetElementText', { id: await inBanner('.panel') })).value;
  const expected = ['Red flags', 'Worth checking', 'Possible issues', 'What you can do', 'Show me', 'Checked:'];
  const missing = expected.filter((t) => !panelText.includes(t));
  check('firefox signup: details panel shows grouped findings', missing.length === 0, missing.length ? `missing: ${missing.join(', ')}` : '');
  await shot('firefox-signup-details.png');

  check('firefox checkout: banner appears', await visit('checkout.html'));
  await sleep(2000);
  await shot('firefox-checkout.png');
  const loginShown = await (async () => {
    await m.send('WebDriver:Navigate', { url: `http://localhost:${PORT}/login.html` });
    await sleep(4000);
    return (await m.send('WebDriver:ExecuteScript', { script: 'return !!document.querySelector("tcrf-red-flagger")', args: [] })).value;
  })();
  check('firefox login: no banner', !loginShown);

  // Meaning-based matching runs in Firefox's background page: ask it directly from an extension page.
  await m.send('Marionette:SetContext', { value: 'chrome' });
  const { value: uuidJson } = await m.send('WebDriver:ExecuteScript', {
    script: 'return Services.prefs.getStringPref("extensions.webextensions.uuids", "{}");',
    args: []
  });
  await m.send('Marionette:SetContext', { value: 'content' });
  const uuid = JSON.parse(uuidJson)[addonId];
  await m.send('WebDriver:Navigate', { url: `moz-extension://${uuid}/options/options.html` });
  await sleep(800);
  const { value: sem } = await m.send('WebDriver:ExecuteScript', {
    script: `const w = window.wrappedJSObject || window;
      const api = w.browser || w.chrome;
      return api.runtime.sendMessage({ type: 'tcrf:semantic', sentences: arguments[0] }).then((r) => JSON.stringify(r));`,
    args: [["Signing up means we'll send you deals and promotions by text and email.", 'Our office is closed on public holidays.']]
  });
  const parsed = JSON.parse(sem || '{}');
  check(
    'firefox background: meaning-based matching works',
    parsed.ok === true && parsed.matches.length === 1 && parsed.matches[0].ruleId === 'marketing-consent',
    sem
  );
  await m.send('WebDriver:DeleteSession').catch(() => {});
} catch (e) {
  check('firefox run', false, e.stack || String(e));
} finally {
  ff.kill();
  server.close();
  await sleep(800);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    /* Firefox may still hold files */
  }
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
