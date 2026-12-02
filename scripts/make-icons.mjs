// Renders assets/icon.svg to src/icons/icon-{16,32,48,128}.png using a headless browser
// (16/32/48 cropped to the tile, 128 with the store's transparent padding).
// Usage: node scripts/make-icons.mjs
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findBrowser } from './find-browser.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'assets', 'icon.svg'), 'utf8');
const sizes = [16, 32, 48, 128];
// The 128 px icon keeps the 16 px transparent margin the Chrome Web Store asks for. The small
// toolbar/extensions-page icons are cropped to the tile so they stay legible at 16 px.
const cropped = svg.replace('viewBox="0 0 128 128"', 'viewBox="15 15 98 98"');
const svgFor = (size) => (size >= 128 ? svg : cropped);

const html = `<!doctype html><meta charset="utf-8"><body><pre id="out"></pre><script>
const sources = ${JSON.stringify(Object.fromEntries(sizes.map((s) => [s, svgFor(s)])))};
const load = (svg) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
});
(async () => {
  const out = {};
  for (const size of ${JSON.stringify(sizes)}) {
    const img = await load(sources[size]);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, size, size);
    out[size] = c.toDataURL('image/png');
  }
  document.getElementById('out').textContent = 'ICONS:' + JSON.stringify(out) + ':END';
})();
</script>`;

const dir = mkdtempSync(join(tmpdir(), 'tcrf-icons-'));
try {
  const file = join(dir, 'icons.html');
  writeFileSync(file, html);
  const dom = execFileSync(
    findBrowser(),
    ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${join(dir, 'profile')}`, '--virtual-time-budget=3000', '--dump-dom', pathToFileURL(file).href],
    { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }
  );
  const m = /ICONS:(.*?):END/s.exec(dom);
  if (!m) throw new Error('Browser did not render the icons.');
  const icons = JSON.parse(m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
  for (const size of sizes) {
    const png = Buffer.from(icons[size].split(',')[1], 'base64');
    writeFileSync(join(root, 'src', 'icons', `icon-${size}.png`), png);
    console.log(`src/icons/icon-${size}.png  ${png.length} bytes`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
