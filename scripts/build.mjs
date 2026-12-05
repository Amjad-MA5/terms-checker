// Builds store-ready packages:
//   dist/chrome/   + dist/red-flagger-chrome-<version>.zip   (Chrome Web Store, Edge Add-ons, Opera, Brave…)
//   dist/firefox/  + dist/red-flagger-firefox-<version>.zip  (addons.mozilla.org)
//   dist/red-flagger-source-<version>.zip                     (source code upload for addons.mozilla.org)
// No dependencies: includes a tiny ZIP writer (stores require forward-slash paths,
// which some built-in OS zip tools get wrong).
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync, cpSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { deflateRawSync } from 'node:zlib';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');
const dist = join(root, 'dist');

// Firefox needs a stable add-on ID. Keep this value forever once you've published.
const GECKO_ID = '{6f1c8a3e-5b2d-4e7a-9c41-2d8f0b7e3a95}';

const manifest = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8'));
const version = manifest.version;
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const authorName = typeof pkg.author === 'string' ? pkg.author : pkg.author && pkg.author.name;

function listFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || name === 'Thumbs.db') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p));
    else out.push(p);
  }
  return out.sort();
}

// ── minimal ZIP writer ──
const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function dosTime(d) {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  };
}
function zip(dir, outFile, files = listFiles(dir)) {
  const now = dosTime(new Date());
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(relative(dir, file).split(sep).join('/'), 'utf8');
    const data = readFileSync(file);
    const deflated = deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(useDeflate ? 8 : 0, 8);
    local.writeUInt16LE(now.time, 10);
    local.writeUInt16LE(now.date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(useDeflate ? 8 : 0, 10);
    central.writeUInt16LE(now.time, 12);
    central.writeUInt16LE(now.date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + body.length;
  }
  const centralSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  writeFileSync(outFile, Buffer.concat([...locals, ...centrals, end]));
  return files.length;
}

// ── build ──
// Retries help on Windows, where OneDrive/antivirus can briefly lock files in dist/.
const lockedZips = new Set();
for (const name of ['chrome', 'firefox']) {
  rmSync(join(dist, name), { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  try {
    rmSync(join(dist, `red-flagger-${name}-${version}-rebuilt.zip`), { force: true, maxRetries: 3, retryDelay: 200 });
  } catch {
    /* leftover fallback zip still in use; it gets overwritten below if needed */
  }
  try {
    rmSync(join(dist, `red-flagger-${name}-${version}.zip`), { force: true, maxRetries: 5, retryDelay: 300 });
  } catch (e) {
    if (e.code !== 'EPERM' && e.code !== 'EBUSY') throw e;
    lockedZips.add(name); // e.g. the zip is loaded in a browser or being synced
  }
}
mkdirSync(dist, { recursive: true });

const targets = {
  chrome: (m) => m,
  firefox: (m) => {
    const ff = structuredClone(m);
    ff.background = { scripts: ['shared/vectors.js', 'content/rules.js', 'content/examples.js', 'background.js'] };
    delete ff.minimum_chrome_version;
    // Firefox shows this as "Author" in about:addons. Chrome has no such display field, so it's Firefox-only.
    if (authorName) ff.author = authorName;
    ff.browser_specific_settings = {
      gecko: {
        id: GECKO_ID,
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] }
      },
      // Tells addons.mozilla.org the add-on also supports Firefox for Android. Without this key AMO
      // lists it for desktop only. Android 142 is the first release that understands
      // data_collection_permissions (desktop got it in 140).
      gecko_android: {
        strict_min_version: '142.0'
      }
    };
    return ff;
  }
};

for (const [name, transform] of Object.entries(targets)) {
  const out = join(dist, name);
  cpSync(src, out, { recursive: true });
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(transform(manifest), null, 2) + '\n');
  // If the usual zip is locked (open in a browser, or being synced), write a fresh copy next to it.
  const zipName = lockedZips.has(name) ? `red-flagger-${name}-${version}-rebuilt.zip` : `red-flagger-${name}-${version}.zip`;
  const zipFile = join(dist, zipName);
  const count = zip(out, zipFile);
  console.log(`${name.padEnd(8)} dist/${name}/  ->  dist/${zipName}  (${count} files, ${(statSync(zipFile).size / 1024).toFixed(1)} KB)`);
  if (lockedZips.has(name)) {
    console.warn(`         note: dist/red-flagger-${name}-${version}.zip is in use by another program (a browser or OneDrive?) and is OUT OF DATE.`);
  }
}

// ── source package ──
// addons.mozilla.org asks for the source whenever a packaged file was made by a tool. Here that's
// the language model (scripts/build-model.mjs) and the Firefox manifest (this script). The source zip
// holds every file git tracks, as it is on disk right now. New files must be `git add`-ed to be included.
let tracked = null;
try {
  tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    .split('\0')
    .filter(Boolean)
    .map((p) => join(root, p))
    .filter((p) => existsSync(p));
} catch {
  /* not a git checkout (e.g. a downloaded ZIP), or git isn't installed */
}
if (tracked && tracked.length) {
  let sourceName = `red-flagger-source-${version}.zip`;
  try {
    rmSync(join(dist, sourceName), { force: true, maxRetries: 5, retryDelay: 300 });
  } catch (e) {
    if (e.code !== 'EPERM' && e.code !== 'EBUSY') throw e;
    sourceName = `red-flagger-source-${version}-rebuilt.zip`;
  }
  const sourceFile = join(dist, sourceName);
  const count = zip(root, sourceFile, tracked);
  console.log(`${'source'.padEnd(8)} git-tracked files  ->  dist/${sourceName}  (${count} files, ${(statSync(sourceFile).size / 1024).toFixed(1)} KB)`);
} else {
  console.warn('source   skipped: needs a git checkout with git installed.');
}
