/*
 * Turns raw text into findings. Pure functions, no browser APIs except DOMParser
 * (used only by htmlToText), so the rules can be unit-tested in Node.
 */
(function (root) {
  'use strict';
  const TCRF = root.TCRF || (root.TCRF = {});

  const MAX_TEXT = 800000; // characters analysed per document
  const MAX_SENTENCE = 1500;
  const MAX_EVIDENCE = 3; // quotes kept per rule

  /**
   * Normalise whitespace, and build a second copy with "smart" punctuation made plain.
   * Every replacement is one character for one character, so offsets line up between
   * `orig` (shown to the user) and `norm` (matched against the rules).
   */
  function prepareText(raw) {
    const orig = String(raw || '')
      .slice(0, MAX_TEXT)
      .replace(/\r\n?/g, '\n')
      .replace(/[  -​  　﻿]/g, ' ')
      .replace(/[ \t\f\v]+/g, ' ')
      .replace(/ *\n[\n ]*/g, '\n');
    const norm = orig
      .replace(/[‘’‚‛′ʼ]/g, "'")
      .replace(/[“”„‟″]/g, '"')
      .replace(/[‐-―−]/g, '-');
    return { orig, norm };
  }

  /** Returns [start, end] ranges of sentence-ish chunks. */
  function sentenceRanges(text) {
    const out = [];
    const push = (s, e) => {
      while (s < e && /\s/.test(text[s])) s++;
      while (e > s && /\s/.test(text[e - 1])) e--;
      if (e - s < 8) return;
      if (e - s <= MAX_SENTENCE) {
        out.push([s, e]);
        return;
      }
      // Very long run-on chunk: split on semicolons, then hard-wrap at a space.
      const piece = text.slice(s, e);
      const semi = piece.lastIndexOf('; ', MAX_SENTENCE);
      let cut = semi > 200 ? semi + 1 : piece.lastIndexOf(' ', MAX_SENTENCE);
      if (cut < 200) cut = MAX_SENTENCE;
      push(s, s + cut);
      push(s + cut, e);
    };
    const lineRe = /[^\n]+/g;
    let line;
    while ((line = lineRe.exec(text))) {
      const base = line.index;
      const str = line[0];
      const br = /[.!?]["')\]]*\s+(?=["'(\[]?[A-Z0-9])/g;
      let last = 0;
      let b;
      while ((b = br.exec(str))) {
        push(base + last, base + b.index + b[0].length);
        last = b.index + b[0].length;
      }
      push(base + last, base + str.length);
    }
    return out;
  }

  function matchRule(rule, sentence) {
    let negated = null; // computed lazily
    for (const p of rule.patterns) {
      const re = p instanceof RegExp ? p : p.re;
      const m = re.exec(sentence);
      if (!m) continue;
      if (!p.ignoreNegation && rule.negations) {
        if (negated === null) negated = rule.negations.some((n) => n.test(sentence));
        if (negated) continue;
      }
      let start = m.index;
      let end = m.index + m[0].length;
      if (m.indices && m.indices[1]) [start, end] = m.indices[1];
      // Patterns often stop on a word stem ("charg"); highlight whole words.
      while (end < sentence.length && /[A-Za-z0-9]/.test(sentence[end])) end++;
      return { start, end };
    }
    return null;
  }

  /**
   * Analyse one document.
   * @returns {Object<string, {mentions:number, evidence:Array}>} keyed by rule id
   */
  function analyzeText(raw, source) {
    const { orig, norm } = prepareText(raw);
    const hits = {};
    const seen = new Set();
    for (const [s, e] of sentenceRanges(norm)) {
      const sentence = norm.slice(s, e);
      const key = sentence.toLowerCase();
      if (seen.has(key)) continue; // pages often repeat the same fine print
      seen.add(key);
      for (const rule of TCRF.RULES) {
        if (!rule.patterns) continue;
        if (rule.hint && !rule.hint.test(sentence)) continue;
        const m = matchRule(rule, sentence);
        if (!m) continue;
        const h = hits[rule.id] || (hits[rule.id] = { mentions: 0, evidence: [] });
        h.mentions++;
        if (h.evidence.length < MAX_EVIDENCE) {
          h.evidence.push({ text: orig.slice(s, e), start: m.start, end: m.end, source: source || null });
        }
      }
    }
    return hits;
  }

  /**
   * Merge per-document hits into one report, in the order the parts are given
   * (put the current page first so its quotes are shown first).
   * @param {Array<{source:Object, hits:Object}>} parts
   */
  function buildReport(parts, options) {
    const showLow = !options || options.showLow !== false;
    const byRule = new Map();
    for (const part of parts) {
      if (!part || !part.hits) continue;
      for (const [id, h] of Object.entries(part.hits)) {
        if (!TCRF.RULES_BY_ID[id]) continue;
        const cur = byRule.get(id) || { mentions: 0, evidence: [] };
        cur.mentions += h.mentions || 0;
        for (const ev of h.evidence || []) {
          if (cur.evidence.length >= MAX_EVIDENCE) break;
          cur.evidence.push({ ...ev, source: ev.source || part.source || null });
        }
        byRule.set(id, cur);
      }
    }

    // A good sign is hidden if the matching red flag was also found (red flag wins).
    for (const rule of TCRF.RULES) {
      if (rule.kind === 'good' && rule.suppressedBy && rule.suppressedBy.some((id) => byRule.has(id))) {
        byRule.delete(rule.id);
      }
    }

    const order = new Map(TCRF.RULES.map((r, i) => [r.id, i]));
    const findings = [];
    const goods = [];
    for (const [id, h] of byRule) {
      const rule = TCRF.RULES_BY_ID[id];
      const item = { rule, mentions: h.mentions, evidence: h.evidence };
      if (rule.kind === 'good') goods.push(item);
      else if (rule.severity !== 'low' || showLow) findings.push(item);
    }
    const rank = TCRF.SEVERITY_RANK;
    findings.sort((a, b) => rank[b.rule.severity] - rank[a.rule.severity] || order.get(a.rule.id) - order.get(b.rule.id));
    goods.sort((a, b) => order.get(a.rule.id) - order.get(b.rule.id));

    const counts = { high: 0, medium: 0, low: 0, good: goods.length };
    for (const f of findings) counts[f.rule.severity]++;
    const level = counts.high ? 'high' : counts.medium ? 'medium' : counts.low ? 'low' : 'none';
    return { findings, goods, counts, level };
  }

  const BLOCK_SELECTOR =
    'p,div,li,ul,ol,dl,dt,dd,h1,h2,h3,h4,h5,h6,tr,td,th,table,section,article,main,aside,header,footer,blockquote,pre,hr,address,figcaption,summary,details,label,legend,fieldset';

  /** Extract readable text from a fetched HTML document without running any of its scripts. */
  function htmlToText(html, contentType) {
    if (/text\/plain/i.test(contentType || '')) return String(html || '');
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const body = doc.body;
    if (!body) return '';
    body
      .querySelectorAll('script,style,noscript,template,svg,canvas,iframe,object,embed,nav,[role="navigation"],button,select,input,textarea')
      .forEach((n) => n.remove());
    // Collapse source-code whitespace the way a browser would, so line breaks inside a
    // paragraph's HTML don't split sentences. Real breaks are added back below.
    const walker = doc.createTreeWalker(body, 4 /* NodeFilter.SHOW_TEXT */);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.parentElement || !n.parentElement.closest('pre')) n.nodeValue = n.nodeValue.replace(/\s+/g, ' ');
    }
    body.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
    body.querySelectorAll(BLOCK_SELECTOR).forEach((el) => {
      el.prepend('\n');
      el.append('\n');
    });
    return body.textContent || '';
  }

  /** Strip `source` from evidence (for compact caching). */
  function stripSources(hits) {
    const out = {};
    for (const [id, h] of Object.entries(hits || {})) {
      out[id] = { mentions: h.mentions, evidence: h.evidence.map(({ text, start, end }) => ({ text, start, end })) };
    }
    return out;
  }

  /** Re-attach a source to cached evidence. */
  function withSource(hits, source) {
    const out = {};
    for (const [id, h] of Object.entries(hits || {})) {
      out[id] = { mentions: h.mentions, evidence: (h.evidence || []).map((ev) => ({ ...ev, source })) };
    }
    return out;
  }

  Object.assign(TCRF, {
    prepareText,
    sentenceRanges,
    analyzeText,
    buildReport,
    htmlToText,
    stripSources,
    withSource,
    MAX_EVIDENCE
  });
})(globalThis);
