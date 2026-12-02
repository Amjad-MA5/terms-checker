// Converts the Model2Vec "potion-base-8M" static embedding model (MIT licensed,
// https://huggingface.co/minishlab/potion-base-8M) into the compact files the extension ships:
//
//   src/model/vectors.bin   int8 embeddings + one float32 scale per token (~7.6 MB)
//   src/model/vocab.txt     WordPiece vocabulary, one token per line (line number = token id)
//
// Usage:
//   1. Download model.safetensors and tokenizer.json from the Hugging Face page above into a folder.
//   2. node scripts/build-model.mjs <that-folder>
//
// vectors.bin layout (little-endian):
//   bytes 0-7   "TCRFVEC1"
//   uint32      vocabulary size (V)
//   uint32      dimensions (D)
//   float32[V]  per-token scale
//   int8[V*D]   quantised embeddings (value = int8 * scale)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = process.argv[2] && resolve(process.argv[2]);
if (!srcDir) {
  console.error('Usage: node scripts/build-model.mjs <folder with model.safetensors and tokenizer.json>');
  process.exit(1);
}

// ── read safetensors ──
const raw = readFileSync(join(srcDir, 'model.safetensors'));
const headerLen = Number(raw.readBigUInt64LE(0));
const header = JSON.parse(raw.subarray(8, 8 + headerLen).toString('utf8'));
const t = header.embeddings;
if (!t || t.dtype !== 'F32' || t.shape.length !== 2) throw new Error('Unexpected tensor layout: ' + JSON.stringify(header));
const [V, D] = t.shape;
const base = 8 + headerLen + t.data_offsets[0];
const floats = new Float32Array(raw.buffer.slice(raw.byteOffset + base, raw.byteOffset + base + V * D * 4));

// ── read vocabulary ──
const tok = JSON.parse(readFileSync(join(srcDir, 'tokenizer.json'), 'utf8'));
if (tok.model.type !== 'WordPiece') throw new Error('Expected a WordPiece tokenizer');
const vocab = new Array(V);
for (const [token, id] of Object.entries(tok.model.vocab)) vocab[id] = token;
if (vocab.some((v) => v === undefined || /[\r\n]/.test(v))) throw new Error('Vocabulary has gaps or newlines');

// ── quantise: symmetric int8 per row ──
const scales = new Float32Array(V);
const q = new Int8Array(V * D);
let maxErr = 0;
for (let i = 0; i < V; i++) {
  let maxAbs = 0;
  for (let j = 0; j < D; j++) maxAbs = Math.max(maxAbs, Math.abs(floats[i * D + j]));
  const s = maxAbs / 127 || 1;
  scales[i] = s;
  for (let j = 0; j < D; j++) {
    const v = Math.round(floats[i * D + j] / s);
    q[i * D + j] = v;
    maxErr = Math.max(maxErr, Math.abs(v * s - floats[i * D + j]) / (maxAbs || 1));
  }
}

const out = Buffer.alloc(16 + V * 4 + V * D);
out.write('TCRFVEC1', 0, 'ascii');
out.writeUInt32LE(V, 8);
out.writeUInt32LE(D, 12);
Buffer.from(scales.buffer).copy(out, 16);
Buffer.from(q.buffer).copy(out, 16 + V * 4);

const modelDir = join(root, 'src', 'model');
mkdirSync(modelDir, { recursive: true });
writeFileSync(join(modelDir, 'vectors.bin'), out);
writeFileSync(join(modelDir, 'vocab.txt'), vocab.join('\n'));
console.log(`vectors.bin: ${V} tokens x ${D} dims, ${(out.length / 1048576).toFixed(2)} MB (max relative quantisation error ${(maxErr * 100).toFixed(2)}%)`);
console.log(`vocab.txt:   ${V} tokens`);
