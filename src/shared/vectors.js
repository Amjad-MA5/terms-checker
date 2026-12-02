/*
 * Meaning-based ("vector") matching, fully on-device.
 *
 * Model: Model2Vec "potion-base-8M" (MIT, https://huggingface.co/minishlab/potion-base-8M), a static
 * embedding model distilled from the bge-base-en-v1.5 sentence transformer. A sentence's vector is the
 * mean of its WordPiece token vectors, L2-normalised. That makes it tiny and very fast (no neural
 * network to run), while still placing sentences with similar meaning close together.
 *
 * Matching: each red flag has example sentences (rule.examples). A sentence, or one of its clauses,
 * matches a rule when it is close enough to one of those examples AND closer to it than to any of the
 * NEUTRAL examples of ordinary legal boilerplate. Negation is handled separately, because averaged
 * embeddings can't tell "we sell your data" from "we do not sell your data".
 *
 * Runs in the background worker (one copy of the model for all tabs) and in Node for tests.
 */
(function (root) {
  'use strict';
  const TCRF = root.TCRF || (root.TCRF = {});

  // ───────────────────────── WordPiece tokenizer (BERT uncased) ─────────────────────────

  const PUNCT = /[!-/:-@[-`{-~\p{P}]/u;
  const PIECES = /[!-/:-@[-`{-~\p{P}]|[^\s!-/:-@[-`{-~\p{P}]+/gu;
  const CJK = /([㐀-䶿一-鿿豈-﫿\u{20000}-\u{2a6df}\u{2a700}-\u{2ebef}\u{2f800}-\u{2fa1f}])/gu;

  function createTokenizer(vocabList) {
    const vocab = new Map();
    vocabList.forEach((t, i) => vocab.set(t, i));
    const unk = vocab.get('[UNK]');
    const cache = new Map();

    function wordPiece(word) {
      const cached = cache.get(word);
      if (cached) return cached;
      let ids = [];
      if (word.length > 100) ids = [unk];
      else {
        let start = 0;
        while (start < word.length) {
          let end = word.length;
          let id;
          while (start < end) {
            const sub = (start > 0 ? '##' : '') + word.slice(start, end);
            id = vocab.get(sub);
            if (id !== undefined) break;
            end--;
          }
          if (id === undefined) {
            ids = [unk];
            break;
          }
          ids.push(id);
          start = end;
        }
      }
      if (cache.size > 50000) cache.clear();
      cache.set(word, ids);
      return ids;
    }

    /** BertNormalizer (clean, CJK spacing, lowercase + strip accents) → BertPreTokenizer → WordPiece. */
    function encode(text) {
      const clean = String(text)
        .replace(/[\u0000�\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '')
        .replace(/\s/g, ' ')
        .replace(CJK, ' $1 ')
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{Mn}/gu, '');
      const out = [];
      for (const word of clean.match(PIECES) || []) {
        for (const id of wordPiece(word)) if (id !== unk) out.push(id);
      }
      return out;
    }

    return { encode, vocab, unk, isPunct: (c) => PUNCT.test(c) };
  }

  // ───────────────────────── Static embedding model ─────────────────────────

  function loadModel(buffer, vocabText) {
    const bytes = new Uint8Array(buffer);
    const magic = String.fromCharCode(...bytes.subarray(0, 8));
    if (magic !== 'TCRFVEC1') throw new Error('Not a Red-Flagger vector file');
    const view = new DataView(buffer instanceof ArrayBuffer ? buffer : bytes.buffer, bytes.byteOffset);
    const V = view.getUint32(8, true);
    const D = view.getUint32(12, true);
    const scales = new Float32Array(bytes.buffer.slice(bytes.byteOffset + 16, bytes.byteOffset + 16 + V * 4));
    const data = new Int8Array(bytes.buffer, bytes.byteOffset + 16 + V * 4, V * D);
    const vocabList = vocabText.split('\n');
    if (vocabList.length !== V) throw new Error(`Vocabulary size mismatch (${vocabList.length} vs ${V})`);
    const tokenizer = createTokenizer(vocabList);

    /** Mean of token vectors from ids[from..to), L2-normalised. Returns null if empty. */
    function embedIds(ids, from = 0, to = ids.length) {
      if (to <= from) return null;
      const v = new Float32Array(D);
      for (let k = from; k < to; k++) {
        const id = ids[k];
        const s = scales[id];
        const off = id * D;
        for (let j = 0; j < D; j++) v[j] += data[off + j] * s;
      }
      let n = 0;
      for (let j = 0; j < D; j++) n += v[j] * v[j];
      n = Math.sqrt(n);
      if (!n) return null;
      for (let j = 0; j < D; j++) v[j] /= n;
      return v;
    }

    return {
      dim: D,
      size: V,
      tokenizer,
      encode: tokenizer.encode,
      embedIds,
      embed: (text) => embedIds(tokenizer.encode(text))
    };
  }

  function dot(a, b) {
    let s = 0;
    for (let j = 0; j < a.length; j++) s += a[j] * b[j];
    return s;
  }

  // ───────────────────────── Semantic matcher ─────────────────────────

  // Calibrated on held-out paraphrases vs everyday sentences (see tests/semantic.test.mjs).
  const DEFAULTS = {
    threshold: 0.56, // minimum cosine similarity to a rule's closest example
    goodThreshold: 0.66, // good signs need a higher bar: a false reassurance is worse than a miss
    margin: 0.06, // ...and this much closer than to the closest neutral example
    maxPerSentence: 1,
    minWords: 6, // shortest sentence considered
    minClauseWords: 7 // shortest clause considered on its own (short fragments are unreliable)
  };

  // Words that flip meaning. Phrases where they don't (e.g. "no later than", "without notice")
  // are removed before checking.
  const NEGATION = /\b(?:not|never|no|none|nothing|neither|nor|without|cannot|unable)\b|n't\b/i;
  const NOT_REALLY_NEGATION =
    /\b(?:no|not) (?:later|earlier|less|more|fewer) than\b|\bwithout (?:prior |advance |further |any |our |a |an )?(?:notice|cause|reason|warning|liability|limitation|consent|your consent|charge to us|explanation)\b|\bno matter\b|\bno questions asked\b|\bnot only\b|\bnot limited to\b|\bnotwithstanding\b|\bif you (?:do not|don't|fail to|did not|didn't) (?:cancel|opt out|turn off|end|stop)\b|\bif you(?:'re| are) not (?:completely |fully |100% )?(?:satisfied|happy)\b/gi;
  const hasNegation = (s) => NEGATION.test(s.replace(NOT_REALLY_NEGATION, ' '));

  /**
   * Precompute example vectors.
   * @param model     from loadModel
   * @param rules     TCRF.RULES (rules with `examples`)
   * @param neutral   array of ordinary sentences that should match nothing
   */
  function buildIndex(model, rules, neutral, options) {
    const opts = { ...DEFAULTS, ...(options || {}) };
    const entries = [];
    for (const rule of rules) {
      const sem = rule.semantic || {};
      if (!rule.examples || !rule.examples.length || sem.off) continue;
      const vecs = rule.examples.map((e) => model.embed(e)).filter(Boolean);
      if (!vecs.length) continue;
      // Centroid lets us skip rules that are clearly unrelated to a sentence.
      const c = new Float32Array(model.dim);
      for (const v of vecs) for (let j = 0; j < c.length; j++) c[j] += v[j];
      let n = Math.sqrt(dot(c, c)) || 1;
      for (let j = 0; j < c.length; j++) c[j] /= n;
      entries.push({
        rule,
        vecs,
        centroid: c,
        threshold: sem.threshold || (rule.kind === 'good' ? opts.goodThreshold : opts.threshold),
        // Rules whose wording is normally affirmative ("we may sell…") are rejected when the sentence
        // is negated. Rules whose red flag is itself negative ("you may not join a class action")
        // opt out with guard:false; rules like "no refunds" instead `require` a matching pattern.
        guard: sem.guard !== false && !sem.require,
        require: sem.require || null,
        // Topic gate: every regex must appear somewhere in the sentence. Much looser than the
        // patterns, but it stops sentences that are merely *about* subscriptions or disputes.
        gate: sem.gate ? [].concat(sem.gate) : [],
        reject: sem.reject || null,
        rivals: sem.rivals || []
      });
    }
    const neutralVecs = (neutral || []).map((s) => model.embed(s)).filter(Boolean);
    return { model, entries, neutralVecs, opts };
  }

  /** Split a sentence into overlapping "views": the whole thing, its clauses, and windows for long ones. */
  function views(sentence, ids, model, minWords) {
    const out = [{ start: 0, end: sentence.length, ids }];
    // Clauses split at , ; : ( ) and before a few joining words.
    const parts = [];
    const re = /[^,;:()]+/g;
    let m;
    while ((m = re.exec(sentence))) parts.push([m.index, m.index + m[0].length]);
    // Merge tiny clauses into their neighbour so every clause has enough words to mean something.
    const merged = [];
    for (const p of parts) {
      const words = sentence.slice(p[0], p[1]).trim().split(/\s+/).length;
      if (merged.length && (words < minWords || merged[merged.length - 1].words < minWords)) {
        const last = merged[merged.length - 1];
        last.end = p[1];
        last.words += words;
      } else merged.push({ start: p[0], end: p[1], words });
    }
    if (merged.length > 1) {
      for (const c of merged) {
        if (c.words < minWords) continue;
        out.push({ start: c.start, end: c.end, ids: model.encode(sentence.slice(c.start, c.end)) });
        if (out.length > 12) break;
      }
    }
    // Long run-on sentences without punctuation: sliding windows of ~24 words.
    const words = [...sentence.matchAll(/\S+/g)];
    if (words.length > 40 && merged.length <= 2) {
      for (let i = 0; i + 12 < words.length && out.length < 16; i += 12) {
        const a = words[i].index;
        const last = words[Math.min(i + 23, words.length - 1)];
        const b = last.index + last[0].length;
        out.push({ start: a, end: b, ids: model.encode(sentence.slice(a, b)) });
      }
    }
    return out;
  }

  /**
   * Score sentences against every rule.
   * @param index      from buildIndex
   * @param sentences  array of strings (already normalised: straight quotes, collapsed spaces)
   * @returns array of { i, ruleId, start, end, score }
   */
  function scan(index, sentences) {
    const { model, entries, neutralVecs, opts } = index;
    const results = [];
    sentences.forEach((sentence, i) => {
      const wordCount = sentence.split(/\s+/).length;
      if (wordCount < opts.minWords || sentence.length > 2000) return;
      // Headings and link fragments ("Resolving Disputes and Ending Terms") aren't statements.
      if (!/[.!?:;"')\]]\s*$/.test(sentence) && wordCount <= 10) return;
      const ids = model.encode(sentence);
      if (ids.length < 3) return;
      const negated = hasNegation(sentence);
      const vs = views(sentence, ids, model, opts.minClauseWords);
      for (const v of vs) v.vec = model.embedIds(v.ids);

      // Neutral similarity per view, computed lazily.
      const neutralSim = new Map();
      const neutralOf = (v) => {
        if (!neutralSim.has(v)) {
          let best = -1;
          for (const n of neutralVecs) best = Math.max(best, dot(v.vec, n));
          neutralSim.set(v, best);
        }
        return neutralSim.get(v);
      };

      const found = [];
      for (const entry of entries) {
        if (entry.guard && negated) continue;
        if (entry.require && !entry.require.test(sentence)) continue;
        if (entry.reject && entry.reject.test(sentence)) continue;
        if (entry.rule.negations && entry.rule.negations.some((n) => n.test(sentence))) continue;
        let best = null;
        for (const v of vs) {
          if (!v.vec) continue;
          if (dot(v.vec, entry.centroid) < entry.threshold - 0.2) continue; // clearly unrelated
          // The topic gate applies to the matched part itself, so a clause like "you agree to the
          // Paid Subscription Terms" can't borrow "trial" from elsewhere in the sentence.
          if (entry.gate.length) {
            const text = v.start === 0 && v.end === sentence.length ? sentence : sentence.slice(v.start, v.end);
            if (entry.gate.some((g) => !g.test(text))) continue;
          }
          let s = -1;
          for (const e of entry.vecs) s = Math.max(s, dot(v.vec, e));
          if (s < entry.threshold) continue;
          if (s < neutralOf(v) + opts.margin) continue;
          if (!best || s > best.score) best = { score: s, start: v.start, end: v.end };
        }
        if (best) {
          // Trim the highlighted span to whole words without surrounding punctuation/space.
          let { start, end } = best;
          while (start < end && /[\s,;:()]/.test(sentence[start])) start++;
          while (end > start && /[\s,;:()]/.test(sentence[end - 1])) end--;
          found.push({ i, ruleId: entry.rule.id, start, end, score: Math.round(best.score * 1000) / 1000, rivals: entry.rivals });
        }
      }
      // Competing rules (e.g. "Hard to cancel" vs "Cancel anytime"): the closer meaning wins.
      const kept = found.filter((m) => !found.some((o) => o !== m && m.rivals.includes(o.ruleId) && o.score > m.score));
      // One sentence usually says one thing: keep the closest rule (plus near-ties).
      kept.sort((a, b) => b.score - a.score);
      kept.forEach((m, k) => {
        if (k >= opts.maxPerSentence && m.score < kept[0].score - 0.01) return;
        results.push({ i: m.i, ruleId: m.ruleId, start: m.start, end: m.end, score: m.score });
      });
    });
    return results;
  }

  TCRF.vectors = { createTokenizer, loadModel, buildIndex, scan, hasNegation, dot, DEFAULTS };
})(globalThis);
