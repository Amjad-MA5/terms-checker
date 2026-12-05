/*
 * The on-page banner. Rendered inside a closed Shadow DOM so the website's CSS can't
 * break it and the website's scripts can't read it. All text from web pages is inserted
 * with textContent / text nodes — never as HTML.
 */
(function (root) {
  'use strict';
  const TCRF = root.TCRF || (root.TCRF = {});

  const MAX_CHIPS = 6;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  let host = null;
  let shadow = null;
  let current = null; // { report, opts }
  let expanded = false;
  let minimized = false;
  let noticeTimer = null;
  let animateIn = false; // play the entrance animation on the next draw only, not on every re-render
  const openRows = new Set(); // rule ids whose details the reader has open
  let autoOpened = false; // the first finding opens by itself, once per banner

  // ───────────────────────── tiny DOM helpers ─────────────────────────

  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    for (const c of children.flat(Infinity)) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : String(c));
    }
    return el;
  }

  /** `paths`: path data strings, or { d, ...attributes } for a path that needs its own attributes. */
  function svg(paths, size = 20, extra = {}) {
    const el = document.createElementNS(SVG_NS, 'svg');
    el.setAttribute('viewBox', '0 0 24 24');
    el.setAttribute('width', size);
    el.setAttribute('height', size);
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('focusable', 'false');
    for (const p of paths) {
      const spec = typeof p === 'string' ? { d: p } : p;
      const path = document.createElementNS(SVG_NS, 'path');
      for (const [k, v] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...extra, ...spec })) {
        path.setAttribute(k, v);
      }
      el.append(path);
    }
    return el;
  }

  /** The Red-Flagger mark (assets/icon.svg in flat colours), so the banner is recognisable on any site. */
  function brandMark(size) {
    const el = document.createElementNS(SVG_NS, 'svg');
    el.setAttribute('viewBox', '16 16 96 96');
    el.setAttribute('width', size);
    el.setAttribute('height', size);
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('focusable', 'false');
    el.setAttribute('class', 'mark');
    const shapes = [
      ['rect', { x: 16, y: 16, width: 96, height: 96, rx: 24, fill: '#1c1c20' }],
      ['path', { d: 'M50 37H86L74.5 51.5L86 66H50Z', fill: '#e5484d', stroke: '#e5484d', 'stroke-width': 7, 'stroke-linejoin': 'round' }],
      ['rect', { x: 38, y: 31, width: 10, height: 66, rx: 5, fill: '#f4f4f5' }]
    ];
    for (const [tag, attrs] of shapes) {
      const shape = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) shape.setAttribute(k, v);
      el.append(shape);
    }
    return el;
  }

  // ───────────────────────── icons ─────────────────────────
  // One line-icon set (24px grid, 2px stroke) so every finding reads the same on every OS,
  // instead of emoji that look different on Windows, macOS and Android.

  const circle = (cx, cy, r) => `M${cx} ${cy - r}a${r} ${r} 0 1 0 0 ${2 * r}a${r} ${r} 0 1 0 0 ${-2 * r}z`;
  const rect = (x, y, w, ht, r) =>
    `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${ht - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - ht}a${r} ${r} 0 0 1 ${r} ${-r}z`;
  const DOT = (cx, cy) => ({ d: `M${cx} ${cy}h.01`, 'stroke-width': 2.6 });

  const USERS = ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', circle(9, 7, 4)];
  const RULE_ICONS = {
    'auto-renewal': ['m17 2 4 4-4 4', 'M3 11v-1a4 4 0 0 1 4-4h14', 'm7 22-4-4 4-4', 'M21 13v1a4 4 0 0 1-4 4H3'],
    'trial-converts': [
      'M5 22h14',
      'M5 2h14',
      'M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22',
      'M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2'
    ],
    'hard-to-cancel': [
      'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z'
    ],
    'cancel-deadline': [rect(3, 4, 18, 18, 2), 'M16 2v4', 'M8 2v4', 'M3 10h18', 'm14 14-4 4', 'm10 14 4 4'],
    'no-refunds': [circle(12, 12, 10), 'm4.9 4.9 14.2 14.2'],
    'price-changes': ['M22 7 13.5 15.5 8.5 10.5 2 17', 'M16 7h6v6'],
    'extra-fees': [
      'M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z',
      'M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8',
      'M12 17.5v-11'
    ],
    arbitration: [
      'm16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1z',
      'm2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1z',
      'M7 21h10',
      'M12 3v18',
      'M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2'
    ],
    'class-action-waiver': [...USERS, 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
    'jury-waiver': ['M3 22h18', 'M6 18v-7', 'M10 18v-7', 'M14 18v-7', 'M18 18v-7', 'M12 2 20 7H4z'],
    'claim-deadline': ['M10 2h4', 'm12 14 3-3', circle(12, 14, 8)],
    indemnify: ['M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16', rect(2, 6, 20, 14, 2)],
    'liability-limit': ['M5 3h14', 'm18 13-6-6-6 6', 'M12 7v14'],
    'terms-can-change': ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z'],
    'account-termination': [...USERS, 'm17 8 5 5', 'm22 8-5 5'],
    forfeit: [circle(8, 8, 6), 'M18.09 10.37A6 6 0 1 1 10.34 18', 'M7 6h1v4', 'm16.71 13.88.7.71-2.82 2.82'],
    'content-license': [rect(3, 3, 18, 18, 2), circle(9, 9, 2), 'm21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21'],
    'sells-data': [
      'M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z',
      DOT(7.5, 7.5)
    ],
    'shares-data': [circle(18, 5, 3), circle(6, 12, 3), circle(18, 19, 3), 'm8.59 13.51 6.83 3.98', 'm15.41 6.51-6.82 3.98'],
    'ai-training': [
      rect(4, 4, 16, 16, 2),
      'M9 9h6v6H9z',
      'M15 2v2',
      'M15 20v2',
      'M2 15h2',
      'M2 9h2',
      'M20 15h2',
      'M20 9h2',
      'M9 2v2',
      'M9 20v2'
    ],
    'sensitive-data': ['M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0', circle(12, 12, 3)],
    'marketing-consent': [rect(2, 4, 20, 16, 2), 'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7'],
    'data-retention': [rect(2, 3, 20, 5, 1), 'M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8', 'M10 12h4'],
    prechecked: [rect(3, 3, 18, 18, 2), 'm9 12 2 2 4-4']
  };
  const GOOD_ICON = [circle(12, 12, 10), 'm9 12 2 2 4-4'];
  const FALLBACK_ICON = ['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z', 'M14 2v4a2 2 0 0 0 2 2h4', 'M16 13H8', 'M16 17H8', 'M10 9H8'];
  const ruleIcon = (rule, size) => svg(RULE_ICONS[rule.id] || (rule.kind === 'good' ? GOOD_ICON : FALLBACK_ICON), size);

  const SHIELD = 'M12 2.8 4.6 5.6v5.8c0 4.6 3.1 8.6 7.4 9.9 4.3-1.3 7.4-5.3 7.4-9.9V5.6L12 2.8z';
  const icons = {
    shield: (level, size) => svg(level === 'none' ? [SHIELD, 'm8.8 12.2 2.2 2.2 4.4-4.6'] : [SHIELD, 'M12 8v4.6', DOT(12, 16.2)], size),
    close: () => svg(['M6 6l12 12M18 6 6 18'], 16),
    minimize: () => svg(['M5 12h14'], 16),
    chevron: (size = 16) => svg(['m6 9 6 6 6-6'], size),
    external: () => svg(['M15 3h6v6', 'M10 14 21 3', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'], 12),
    arrow: () => svg(['M5 12h14', 'm13 6 6 6-6 6'], 13),
    bulb: () =>
      svg(['M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5', 'M9 18h6', 'M10 22h4'], 15),
    page: () => svg(['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z', 'M14 2v4a2 2 0 0 0 2 2h4'], 13),
    link: () =>
      svg(['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'], 13),
    check: (size = 13) => svg(['M20 6 9 17l-5-5'], size, { 'stroke-width': 2.5 }),
    alert: () => svg([circle(12, 12, 10), 'M12 8v4', DOT(12, 16)], 13)
  };

  // ───────────────────────── text helpers ─────────────────────────

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  /** SHOUTY LEGAL TEXT -> Sentence case (ASCII only so offsets stay identical). */
  function readable(text) {
    const letters = text.replace(/[^A-Za-z]/g, '');
    if (letters.length < 20) return text;
    const upper = letters.replace(/[^A-Z]/g, '').length;
    if (upper / letters.length < 0.7) return text;
    const lower = text.replace(/[A-Z]/g, (c) => c.toLowerCase());
    return lower.replace(/(^\s*|[.!?]\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase());
  }

  function snippet(text, start, end) {
    const max = Math.min(420, Math.max(260, end - start + 60));
    let a = Math.max(0, start - Math.floor((max - (end - start)) / 2));
    let b = Math.min(text.length, a + max);
    a = Math.max(0, b - max);
    if (a > 0) {
      const sp = text.indexOf(' ', a);
      if (sp !== -1 && sp < start) a = sp + 1;
    }
    if (b < text.length) {
      const sp = text.lastIndexOf(' ', b);
      if (sp > end) b = sp;
    }
    return {
      pre: (a > 0 ? '…' : '') + text.slice(a, start),
      hit: text.slice(start, end),
      post: text.slice(end, b) + (b < text.length ? '…' : '')
    };
  }

  /** Link straight to the quote using a Text Fragment (#:~:text=…). */
  function fragmentUrl(url, ev) {
    try {
      const u = new URL(url);
      const words = ev.text.slice(ev.start, ev.end).trim().split(/\s+/).filter(Boolean);
      if (!words.length) return url;
      const enc = (s) => encodeURIComponent(s).replace(/-/g, '%2D');
      u.hash =
        ':~:text=' +
        (words.length <= 8 ? enc(words.join(' ')) : enc(words.slice(0, 4).join(' ')) + ',' + enc(words.slice(-3).join(' ')));
      return u.href;
    } catch (e) {
      return url;
    }
  }

  // ───────────────────────── "Show me" on the page ─────────────────────────

  function findTextElement(needle) {
    const n = String(needle || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (n.length < 6 || !document.body) return null;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || parent.closest('script,style,noscript,template')) continue;
      if (node.nodeValue.replace(/\s+/g, ' ').toLowerCase().includes(n)) return parent;
    }
    return null;
  }

  function flash(el) {
    const style = el.style;
    const saved = ['outline', 'outline-offset', 'border-radius', 'transition'].map((p) => [p, style.getPropertyValue(p), style.getPropertyPriority(p)]);
    style.setProperty('transition', 'outline-color .3s', 'important');
    style.setProperty('outline', '3px solid #dc2626', 'important');
    style.setProperty('outline-offset', '4px', 'important');
    style.setProperty('border-radius', '4px', 'important');
    setTimeout(() => {
      for (const [p, v, pri] of saved) {
        if (v) style.setProperty(p, v, pri);
        else style.removeProperty(p);
      }
    }, 2800);
  }

  function revealOnPage(ev) {
    let target = null;
    if (ev.el && ev.el.isConnected) {
      target = (ev.el.labels && ev.el.labels[0]) || ev.el.closest('label') || ev.el;
    }
    if (!target) {
      const hit = ev.text.slice(ev.start, ev.end);
      const candidates = [hit.slice(0, 60), ev.text.slice(0, 40), ev.text.slice(0, 24), hit.split(/\s+/).slice(0, 3).join(' ')];
      for (const c of candidates) {
        target = findTextElement(c);
        if (target) break;
      }
    }
    if (!target && typeof window.find === 'function') {
      // Last resort: the browser's own find, which can match across elements.
      try {
        const sel = window.getSelection();
        sel.removeAllRanges();
        if (window.find(ev.text.slice(ev.start, ev.end).slice(0, 60), false, false, true)) {
          const r = sel.rangeCount && sel.getRangeAt(0);
          target = r && (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement);
        }
      } catch (e) {
        /* ignore */
      }
    }
    if (!target) return false;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    flash(target);
    return true;
  }

  // ───────────────────────── rendering ─────────────────────────

  /** `mount` (optional) renders inside a container instead of over the page, e.g. the welcome-page demo. */
  function ensureHost(position, mount) {
    if (!host) {
      host = document.createElement('tcrf-red-flagger');
      shadow = host.attachShadow({ mode: 'closed' });
    }
    const s = host.style;
    const set = (p, v) => s.setProperty(p, v, 'important');
    set('all', 'initial');
    set('position', mount ? 'absolute' : 'fixed');
    set('left', '0');
    set('right', '0');
    set(position === 'bottom' ? 'bottom' : 'top', '12px');
    s.removeProperty(position === 'bottom' ? 'top' : 'bottom');
    set('z-index', '2147483647');
    set('display', 'flex');
    set('justify-content', minimized ? 'flex-end' : 'center');
    set('padding', minimized ? '0 12px' : '0 8px');
    set('pointer-events', 'none');
    set('margin', '0');
    const parent = mount || document.documentElement || document.body;
    if (host.parentNode !== parent) parent.append(host);
  }

  /** "a", "a and b", "a, b and c" */
  const listing = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] || '');

  function headline(report, opts) {
    const { high, medium, low } = report.counts;
    const possibleFlags = report.findings.filter((f) => f.possible && f.rule.severity !== 'low').length;
    const possibleText = possibleFlags ? plural(possibleFlags, 'possible issue', 'possible issues') : null;
    const when = opts.kind === 'checkout' ? 'before you pay' : opts.kind === 'signup' ? 'before you sign up' : 'in this fine print';
    if (high) {
      const extra = [medium ? `${medium} more worth checking` : null, possibleText].filter(Boolean);
      return {
        title: `${plural(high, 'red flag', 'red flags')} ${when}`,
        sub: extra.length ? `Plus ${listing(extra)}.` : 'Here’s what you’d be agreeing to, in plain English.'
      };
    }
    if (medium) {
      return {
        title: `${plural(medium, 'thing', 'things')} to check ${when}`,
        sub: `Nothing alarming, but worth a look before you agree${possibleText ? `. Plus ${possibleText}` : ''}.`
      };
    }
    if (low) return { title: 'Looks fairly standard', sub: `${plural(low, 'common clause', 'common clauses')} worth knowing about.` };
    const possible = report.counts.possible || 0;
    if (possible) return { title: 'No clear red flags', sub: `But ${plural(possible, 'sentence reads', 'sentences read')} like one. Worth a quick look.` };
    return { title: 'No red flags found', sub: 'We didn’t spot any of the usual traps. It’s still worth skimming the key terms.' };
  }

  const toneOf = (rule) => (rule.kind === 'good' ? 'good' : rule.severity);

  function chipFor(item, onClick) {
    const tone = toneOf(item.rule);
    return h(
      'button',
      {
        class: `chip ${tone}${item.possible ? ' possible' : ''}`,
        type: 'button',
        onclick: onClick,
        title: item.possible ? `Possible: ${item.rule.title} (similar meaning, check the wording)` : item.rule.title
      },
      h('span', { class: 'chip-ic', 'aria-hidden': 'true' }, ruleIcon(item.rule, 14)),
      item.rule.chip,
      item.possible ? h('span', { class: 'chip-q', 'aria-label': 'possible' }, '?') : null
    );
  }

  function sourceLine(ev) {
    const src = ev.source || {};
    const how =
      ev.how === 'meaning'
        ? h('span', { class: 'how', title: 'Found by comparing meaning, not exact words. Read the quote to judge for yourself.' }, 'Similar meaning')
        : null;
    if (src.isPage) {
      return [
        h('span', { class: 'where' }, icons.page(), 'On this page'),
        how,
        h('button', { class: 'linkish', type: 'button', onclick: () => showMe(ev) }, 'Show me', icons.arrow())
      ];
    }
    if (src.url) {
      return [
        h(
          'span',
          { class: 'where' },
          icons.link(),
          'From the ',
          h('a', { href: fragmentUrl(src.url, ev), target: '_blank', rel: 'noopener noreferrer', title: 'Opens the document at this sentence' }, src.label || 'linked document', icons.external())
        ),
        how
      ];
    }
    return [h('span', { class: 'where' }, icons.page(), 'In the fine print'), how];
  }

  function quote(ev) {
    const display = readable(ev.text);
    const { pre, hit, post } = snippet(display, ev.start, ev.end);
    return h(
      'figure',
      { class: 'quote' },
      h('blockquote', null, '“', pre, h('mark', null, hit), post, '”'),
      h('figcaption', null, sourceLine(ev))
    );
  }

  /** Where a finding was spotted, for the collapsed row: "This page", "Terms of Service +1". */
  function foundIn(item) {
    const labels = [];
    for (const ev of item.evidence) {
      const s = ev.source || {};
      const label = s.isPage ? 'This page' : s.label;
      if (label && !labels.includes(label)) labels.push(label);
    }
    return labels.length ? labels[0] + (labels.length > 1 ? ` +${labels.length - 1}` : '') : null;
  }

  function findingRow(item) {
    const { rule } = item;
    const [first, ...rest] = item.evidence;
    const more = Math.max(rest.length, (item.mentions || 0) - 1);
    const where = foundIn(item);
    return h(
      'details',
      {
        class: `row ${toneOf(rule)}${item.possible ? ' possible' : ''}`,
        id: `f-${rule.id}`,
        open: openRows.has(rule.id),
        ontoggle() {
          if (this.open) openRows.add(rule.id);
          else openRows.delete(rule.id);
        }
      },
      h(
        'summary',
        { class: 'row-head' },
        h('span', { class: 'ic', 'aria-hidden': 'true' }, ruleIcon(rule, 16)),
        h('span', { class: 'row-title' }, rule.title),
        where ? h('span', { class: 'row-meta' }, where) : null,
        h('span', { class: 'caret', 'aria-hidden': 'true' }, icons.chevron(16))
      ),
      h(
        'div',
        { class: 'row-body' },
        rule.explain ? h('p', { class: 'explain' }, rule.explain) : null,
        rule.tip ? h('div', { class: 'tip' }, icons.bulb(), h('p', null, h('strong', null, 'What you can do'), rule.tip)) : null,
        first ? quote(first) : null,
        rest.length
          ? h('details', { class: 'more' }, h('summary', null, plural(more, 'more mention', 'more mentions'), icons.chevron(14)), rest.map(quote))
          : more > 0
            ? h('p', { class: 'more-note' }, `Mentioned ${plural(more, 'more time', 'more times')} in the fine print.`)
            : null
      )
    );
  }

  function group(g) {
    return h(
      'section',
      { class: `group ${g.tone}` },
      h('h4', { class: 'group-head' }, h('span', { class: 'dot', 'aria-hidden': 'true' }), g.label, h('span', { class: 'count' }, String(g.items.length))),
      g.note ? h('p', { class: 'group-note' }, g.note) : null,
      h('div', { class: 'rows' }, g.items.map(findingRow))
    );
  }

  function sourcesLine(sources) {
    const parts = [];
    for (const s of sources || []) {
      if (s.isPage) parts.push(h('span', { class: 'src ok' }, icons.check(), 'This page'));
      else if (s.ok) parts.push(h('a', { class: 'src ok', href: s.url, target: '_blank', rel: 'noopener noreferrer' }, icons.check(), s.label));
      else
        parts.push(
          h(
            'a',
            { class: 'src fail', href: s.url, target: '_blank', rel: 'noopener noreferrer', title: 'This page couldn’t be read automatically. Open it to check yourself.' },
            icons.alert(),
            s.label,
            ' (couldn’t read)'
          )
        );
    }
    return parts.length ? h('div', { class: 'checked' }, h('span', { class: 'checked-label' }, 'Checked:'), parts) : null;
  }

  function renderCard() {
    const { report, opts } = current;
    const { title, sub } = headline(report, opts);
    const confirmed = report.findings.filter((f) => !f.possible);
    const flagItems = confirmed.filter((f) => f.rule.severity !== 'low');
    const lowItems = confirmed.filter((f) => f.rule.severity === 'low');
    // Found only by meaning: shown, clearly marked, but never counted as confirmed red flags.
    const possibleItems = report.findings.filter((f) => f.possible);
    const possibleFlags = possibleItems.filter((f) => f.rule.severity !== 'low');
    const confirmedGoods = report.goods.filter((g) => !g.possible);

    const groups = [
      { tone: 'high', label: 'Red flags', items: confirmed.filter((f) => f.rule.severity === 'high') },
      { tone: 'medium', label: 'Worth checking', items: confirmed.filter((f) => f.rule.severity === 'medium') },
      {
        tone: 'possible',
        label: 'Possible issues',
        note: 'These sentences mean something similar, but aren’t worded the usual way. Read the quote to decide.',
        items: possibleItems
      },
      { tone: 'low', label: 'Common fine print, good to know', items: lowItems },
      { tone: 'good', label: 'Good signs', items: report.goods }
    ].filter((g) => g.items.length);

    // Open the most serious finding the first time the details are shown, so it's clear what's inside.
    if (expanded && !autoOpened) {
      autoOpened = true;
      if (!openRows.size && groups.length) openRows.add(groups[0].items[0].rule.id);
    }

    const openTo = (id) => () => {
      expanded = true;
      autoOpened = true;
      openRows.add(id);
      draw();
      const panel = shadow.querySelector('.panel');
      const target = shadow.getElementById(`f-${id}`);
      if (panel && target) {
        panel.scrollTop = Math.max(0, target.offsetTop - 44); // clear the sticky group heading
        target.classList.add('pulse');
        target.querySelector('summary').focus({ preventScroll: true });
      }
    };

    // Keep the banner glanceable: the most serious items as chips, the rest behind "+N more".
    // Confirmed red flags come first; "possible" ones only fill spare room.
    const chipItems = [...flagItems, ...possibleFlags];
    const shown = chipItems.slice(0, MAX_CHIPS);
    const hidden = chipItems.slice(MAX_CHIPS);
    const moreChip = hidden.length
      ? h('button', { class: 'chip rest', type: 'button', onclick: openTo(hidden[0].rule.id) }, `+${hidden.length} more`)
      : lowItems.length
        ? h('button', { class: 'chip rest', type: 'button', onclick: openTo(lowItems[0].rule.id) }, `+${lowItems.length} minor`)
        : null;
    const chips = h(
      'div',
      { class: 'chips' },
      shown.map((f) => chipFor(f, openTo(f.rule.id))),
      moreChip,
      confirmedGoods.slice(0, 2).map((g) => chipFor(g, openTo(g.rule.id)))
    );

    const pending =
      opts.pending && opts.pending.length
        ? h('p', { class: 'pending' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), `Reading the ${opts.pending.join(' and ')}…`)
        : null;

    const panel = expanded
      ? h(
          'div',
          { class: 'panel', id: 'tcrf-panel' },
          groups.map(group),
          h(
            'footer',
            { class: 'foot' },
            sourcesLine(opts.sources),
            h(
              'div',
              { class: 'foot-row' },
              h('span', { class: 'disclaimer' }, brandMark(14), h('span', null, 'Automated plain-English check by ', h('strong', null, 'Red-Flagger'), ', not legal advice.')),
              opts.onPause
                ? h('button', { class: 'linkish', type: 'button', onclick: opts.onPause }, `Don’t check ${opts.host || 'this site'}`)
                : null
            )
          )
        )
      : null;

    const level = displayLevel(report);
    const card = h(
      'section',
      { class: `card${expanded ? ' open' : ''}`, 'data-level': level, role: 'region', 'aria-label': 'Fine print check by Terms & Conditions Red-Flagger' },
      h(
        'header',
        { class: 'bar' },
        h('div', { class: 'badge', 'aria-hidden': 'true' }, icons.shield(level, 20)),
        h('div', { class: 'headline' }, h('p', { class: 'title' }, title), h('p', { class: 'sub' }, sub)),
        h(
          'div',
          { class: 'actions' },
          h(
            'button',
            { class: 'btn', type: 'button', 'aria-expanded': String(expanded), 'aria-controls': 'tcrf-panel', onclick: toggle },
            expanded ? 'Hide details' : 'See details',
            icons.chevron(15)
          ),
          h('button', { class: 'icon-btn', type: 'button', title: 'Minimise', 'aria-label': 'Minimise', onclick: minimize }, icons.minimize()),
          h('button', { class: 'icon-btn', type: 'button', title: 'Close', 'aria-label': 'Close', onclick: hide }, icons.close())
        )
      ),
      chipItems.length || lowItems.length || confirmedGoods.length ? chips : null,
      pending,
      h('p', { class: 'notice', role: 'status', 'aria-live': 'polite' }),
      panel
    );
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && expanded) {
        expanded = false;
        draw();
      }
    });
    return card;
  }

  /** "No red flags" is green only when nothing at all was found, not even a possible issue. */
  function displayLevel(report) {
    return report.level === 'none' && report.counts.possible ? 'low' : report.level;
  }

  function renderPill() {
    const { report } = current;
    const { high, medium, low, possible } = report.counts;
    const label = high
      ? plural(high, 'red flag', 'red flags')
      : medium
        ? `${medium} to check`
        : low
          ? 'Fine print notes'
          : possible
            ? 'Possible issues'
            : 'No red flags';
    const level = displayLevel(report);
    return h(
      'button',
      { class: 'pill', type: 'button', 'data-level': level, onclick: restore, title: 'Open Red-Flagger', 'aria-label': `${label} in the fine print. Open details.` },
      icons.shield(level, 17),
      h('span', null, label)
    );
  }

  function draw() {
    if (!current) return;
    ensureHost(current.opts.position, current.opts.mount);
    const prevPanel = shadow.querySelector('.panel');
    const scroll = prevPanel ? prevPanel.scrollTop : 0;
    const view = minimized ? renderPill() : renderCard();
    if (animateIn) view.classList.add('enter');
    animateIn = false;
    shadow.replaceChildren(h('style', null, CSS), view);
    // Re-renders (e.g. when a linked document finishes loading) keep the reader's place.
    const panel = shadow.querySelector('.panel');
    if (panel && scroll) panel.scrollTop = scroll;
  }

  function notice(text) {
    const el = shadow && shadow.querySelector('.notice');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => el.classList.remove('show'), 4000);
  }

  function toggle() {
    expanded = !expanded;
    draw();
  }

  function minimize() {
    minimized = true;
    expanded = false;
    animateIn = true;
    draw();
  }

  function restore() {
    minimized = false;
    animateIn = true;
    draw();
  }

  function showMe(ev) {
    expanded = false; // get the panel out of the way
    draw();
    if (!revealOnPage(ev)) notice('Couldn’t find that text on screen. It may be inside a collapsed section.');
  }

  // ───────────────────────── public API ─────────────────────────

  /**
   * @param {Object} report  from TCRF.buildReport
   * @param {Object} opts    { kind, position, minimized, pending:[labels], sources, host, onPause }
   */
  function show(report, opts) {
    const firstShow = !current || !host || !host.isConnected;
    current = { report, opts: opts || {} };
    if (firstShow) {
      minimized = !!(opts && opts.minimized);
      expanded = !!(opts && opts.expanded);
      openRows.clear();
      autoOpened = false;
      animateIn = true;
    } else if (opts && opts.restore) {
      if (minimized) animateIn = true;
      minimized = false; // asked for from the toolbar: bring it back fully
    }
    draw();
  }

  function hide() {
    if (host) host.remove();
    current = null;
    expanded = false;
    minimized = false;
    openRows.clear();
    autoOpened = false;
  }

  function isShown() {
    return !!(host && host.isConnected);
  }

  TCRF.banner = { show, hide, isShown, revealOnPage };

  // ───────────────────────── styles ─────────────────────────

  const CSS = `
:host { all: initial; }
*, *::before, *::after { box-sizing: border-box; }
.card, .pill {
  --bg: #ffffff; --fg: #18181b; --fg-2: #3f3f46; --muted: #71717a; --faint: #a1a1aa;
  --line: #ededf0; --line-2: #d9d9de; --soft: #f4f4f5; --soft-2: #ebebee; --tint: #fafafa;
  --link: #2563eb; --mark: #fdecb5;
  --high: #dc2626; --high-bg: #fef2f2; --high-ring: #fecaca;
  --medium: #d97706; --medium-bg: #fffbeb; --medium-ring: #fde68a;
  --low: #71717a; --low-bg: #f4f4f5; --low-ring: #e4e4e7;
  --good: #16a34a; --good-bg: #f0fdf4; --good-ring: #bbf7d0;
  --accent: var(--high); --accent-dark: #f87171;
  font: 400 14px/1.45 "Inter var", Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI Variable Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  color: var(--fg);
  color-scheme: light; /* always the light design, even on dark websites */
  -webkit-font-smoothing: antialiased;
  letter-spacing: normal; text-transform: none; text-align: left;
}
[data-level="medium"] { --accent: var(--medium); --accent-dark: #fbbf24; }
[data-level="low"] { --accent: #52525b; --accent-dark: #d4d4d8; }
[data-level="none"] { --accent: var(--good); --accent-dark: #4ade80; }
p { margin: 0; }
button { font: inherit; color: inherit; }
button:focus-visible, a:focus-visible, summary:focus-visible { outline: 2px solid var(--link); outline-offset: 2px; }

/* ── card ── */
.card {
  pointer-events: auto;
  width: min(720px, 100%);
  max-height: var(--tcrf-card-max, calc(100vh - 24px));
  display: flex; flex-direction: column;
  background: var(--bg);
  border-radius: 16px;
  box-shadow:
    0 0 0 1px rgba(24, 24, 27, .07),
    0 1px 2px rgba(24, 24, 27, .04),
    0 12px 24px -8px rgba(24, 24, 27, .12),
    0 32px 64px -20px rgba(24, 24, 27, .22);
  overflow: hidden;
}
.card.enter { animation: tcrf-in .36s cubic-bezier(.16, 1, .3, 1); }

.bar { display: flex; align-items: flex-start; gap: 12px; padding: 14px 12px 12px 16px; }
.badge {
  flex: none; width: 36px; height: 36px; border-radius: 10px;
  display: grid; place-items: center;
  background: var(--accent); color: #fff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .18), 0 1px 2px rgba(24, 24, 27, .12);
}
.headline { flex: 1; min-width: 0; padding-top: 1px; }
.title { font-size: 15px; font-weight: 600; line-height: 1.35; letter-spacing: -.011em; color: var(--fg); }
.sub { margin-top: 1px; font-size: 13px; line-height: 1.45; color: var(--muted); }
.actions { display: flex; align-items: center; gap: 2px; flex: none; }
.btn {
  display: inline-flex; align-items: center; gap: 6px;
  height: 32px; padding: 0 9px 0 12px; margin-right: 4px;
  border: 0; border-radius: 8px; background: var(--soft); color: var(--fg);
  font-size: 13px; font-weight: 550; line-height: 1; cursor: pointer;
  transition: background-color .15s ease;
}
.btn:hover { background: var(--soft-2); }
.btn svg { color: var(--muted); transition: transform .2s ease; }
.btn[aria-expanded="true"] svg { transform: rotate(180deg); }
.icon-btn {
  width: 32px; height: 32px; display: grid; place-items: center;
  border: 0; border-radius: 8px; background: transparent; color: var(--faint); cursor: pointer;
  transition: background-color .15s ease, color .15s ease;
}
.icon-btn:hover { background: var(--soft); color: var(--fg); }

/* ── chips: neutral, the icon carries the severity colour ── */
.chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 16px 14px 64px; }
.chip {
  --tone: var(--low);
  display: inline-flex; align-items: center; gap: 6px;
  height: 28px; padding: 0 10px 0 8px;
  border: 1px solid transparent; border-radius: 8px;
  background: var(--soft); color: var(--fg-2);
  font-size: 12.5px; font-weight: 500; line-height: 1; white-space: nowrap; cursor: pointer;
  transition: background-color .15s ease, color .15s ease;
}
.chip:hover { background: var(--soft-2); color: var(--fg); }
.chip-ic { display: grid; color: var(--tone); }
.chip.high { --tone: var(--high); }
.chip.medium { --tone: var(--medium); }
.chip.good { --tone: var(--good); background: var(--good-bg); color: #166534; }
.chip.good:hover { background: #dcfce7; }
/* Found by meaning only: outlined and dashed, with a "?" */
.chip.possible { background: transparent; border: 1px dashed var(--line-2); }
.chip.possible:hover { background: var(--tint); }
.chip-q {
  display: inline-grid; place-items: center; width: 14px; height: 14px; margin-right: -2px;
  border-radius: 50%; border: 1px dashed currentColor; font-size: 9.5px; font-weight: 700;
}
.chip.rest { background: transparent; color: var(--muted); padding: 0 8px; font-weight: 550; }
.chip.rest:hover { background: var(--soft); color: var(--fg); }

.pending, .notice { align-items: center; gap: 8px; margin: -4px 16px 12px 64px; font-size: 12.5px; color: var(--muted); }
.pending { display: flex; }
.spinner { flex: none; width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--line-2); border-top-color: var(--fg-2); animation: tcrf-spin .8s linear infinite; }
.notice { display: none; }
.notice.show { display: block; }

/* ── details panel: findings grouped by severity ── */
.panel {
  position: relative;
  border-top: 1px solid var(--line);
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--line-2) transparent;
  max-height: var(--tcrf-panel-max, min(62vh, 560px));
}
.group { padding-bottom: 6px; }
.group + .group { border-top: 1px solid var(--line); }
.group-head {
  --tone: var(--low);
  position: sticky; top: 0; z-index: 1;
  display: flex; align-items: center; gap: 8px;
  margin: 0; padding: 12px 16px 6px;
  background: var(--bg);
  font-size: 12px; font-weight: 600; line-height: 1.2; color: var(--fg);
}
.group-head::after { content: ""; position: absolute; left: 0; right: 0; top: 100%; height: 8px; background: linear-gradient(var(--bg), rgba(255, 255, 255, 0)); pointer-events: none; }
.group.high .group-head { --tone: var(--high); }
.group.medium .group-head { --tone: var(--medium); }
.group.good .group-head { --tone: var(--good); }
.group-head .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--tone); }
.group.possible .group-head .dot { background: transparent; box-shadow: inset 0 0 0 1.5px var(--faint); }
.group-head .count {
  min-width: 18px; height: 18px; padding: 0 5px; border-radius: 6px;
  display: inline-grid; place-items: center;
  background: var(--soft); color: var(--muted); font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums;
}
.group-note { margin: 0 16px 6px; font-size: 12.5px; color: var(--muted); }
.rows { display: grid; gap: 2px; padding: 0 8px; }

.row { --tone: var(--low); --tone-bg: var(--low-bg); --tone-ring: var(--low-ring); border-radius: 12px; transition: background-color .15s ease; }
.row.high { --tone: var(--high); --tone-bg: var(--high-bg); --tone-ring: var(--high-ring); }
.row.medium { --tone: var(--medium); --tone-bg: var(--medium-bg); --tone-ring: var(--medium-ring); }
.row.good { --tone: var(--good); --tone-bg: var(--good-bg); --tone-ring: var(--good-ring); }
.row[open] { background: var(--tint); box-shadow: inset 0 0 0 1px var(--line); }
.row.pulse { animation: tcrf-pulse 1.4s ease-out; }
.row-head {
  list-style: none;
  display: flex; align-items: center; gap: 12px;
  padding: 8px 10px 8px 8px; border-radius: 12px; cursor: pointer;
  transition: background-color .15s ease;
}
.row-head::-webkit-details-marker { display: none; }
.row-head::marker { content: ""; }
.row:not([open]) .row-head:hover { background: var(--tint); }
.ic {
  flex: none; width: 30px; height: 30px; border-radius: 8px;
  display: grid; place-items: center;
  background: var(--tone-bg); color: var(--tone);
  box-shadow: inset 0 0 0 1px var(--tone-ring);
}
.row.possible .ic { background: var(--bg); box-shadow: none; border: 1px dashed var(--line-2); }
.row-title { flex: 1; min-width: 0; font-size: 14px; font-weight: 550; line-height: 1.35; color: var(--fg); }
.row-meta { flex: none; max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--faint); }
.caret { flex: none; display: grid; color: var(--faint); transition: transform .2s ease; }
.row[open] > .row-head .caret { transform: rotate(180deg); }

.row-body { padding: 0 16px 14px 50px; }
.explain { font-size: 13.5px; line-height: 1.55; color: var(--fg-2); }
.tip {
  display: flex; gap: 10px; margin-top: 10px; padding: 10px 12px;
  border-radius: 10px; background: var(--bg); box-shadow: inset 0 0 0 1px var(--line);
  font-size: 13px; line-height: 1.5; color: var(--fg-2);
}
.tip svg { flex: none; margin-top: 2px; color: var(--medium); }
.tip strong { display: block; margin-bottom: 1px; font-size: 12px; font-weight: 600; color: var(--fg); }

.quote { margin: 12px 0 0; padding: 1px 0 1px 12px; border-left: 2px solid var(--line-2); }
.quote blockquote { margin: 0; font-size: 13px; line-height: 1.55; color: var(--muted); overflow-wrap: anywhere; }
mark { background: var(--mark); color: var(--fg); padding: 1px 2px; border-radius: 3px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.quote figcaption { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-top: 6px; font-size: 12px; color: var(--faint); }
.where { display: inline-flex; align-items: center; gap: 5px; }
.where svg { flex: none; }
a { color: var(--link); text-decoration: none; }
a:hover { text-decoration: underline; text-underline-offset: 2px; }
.where a { display: inline-flex; align-items: center; gap: 3px; font-weight: 550; }
.linkish {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 0; border: 0; background: none; color: var(--link);
  font-size: inherit; font-weight: 550; cursor: pointer;
}
.linkish:hover { text-decoration: underline; text-underline-offset: 2px; }
.linkish svg { transition: transform .15s ease; }
.linkish:hover svg { transform: translateX(2px); }
.how {
  padding: 1px 7px; border-radius: 6px; border: 1px dashed var(--line-2);
  font-size: 11px; font-weight: 600; color: var(--fg-2); cursor: help;
}
.more { margin-top: 10px; }
.more > summary {
  list-style: none; display: inline-flex; align-items: center; gap: 4px;
  font-size: 12.5px; font-weight: 550; color: var(--muted); cursor: pointer;
}
.more > summary::-webkit-details-marker { display: none; }
.more > summary::marker { content: ""; }
.more > summary:hover { color: var(--fg); }
.more > summary svg { transition: transform .2s ease; }
.more[open] > summary svg { transform: rotate(180deg); }
.more-note { margin-top: 8px; font-size: 12px; color: var(--faint); }

/* ── footer ── */
.foot {
  display: grid; gap: 8px;
  margin-top: 2px; padding: 12px 16px 14px;
  border-top: 1px solid var(--line); background: var(--tint);
  font-size: 12px; color: var(--muted);
}
.checked { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
.checked-label { font-weight: 600; color: var(--fg-2); }
.src { display: inline-flex; align-items: center; gap: 4px; color: var(--fg-2); }
.src.ok svg { color: var(--good); }
.src.fail { color: var(--muted); }
.src.fail svg { color: var(--medium); }
.foot-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px 16px; }
.disclaimer { display: inline-flex; align-items: center; gap: 6px; }
.disclaimer .mark { flex: none; border-radius: 3px; }
.disclaimer strong { font-weight: 600; color: var(--fg-2); }
.foot .linkish { color: var(--muted); }
.foot .linkish:hover { color: var(--fg); }

/* ── minimised pill ── */
.pill {
  pointer-events: auto;
  display: inline-flex; align-items: center; gap: 8px;
  height: 38px; padding: 0 16px 0 12px;
  border: 0; border-radius: 999px;
  background: #18181b; color: #fafafa;
  font-size: 13px; font-weight: 600; letter-spacing: -.005em; cursor: pointer;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .08), 0 2px 4px rgba(0, 0, 0, .12), 0 14px 32px -10px rgba(0, 0, 0, .45);
  transition: background-color .15s ease, transform .15s ease;
}
.pill svg { color: var(--accent-dark); }
.pill:hover { background: #27272a; }
.pill:active { transform: scale(.97); }
.pill.enter { animation: tcrf-in .3s cubic-bezier(.16, 1, .3, 1); }

/* Slide only, never fade: the banner must be visible even if animations don't run. */
@keyframes tcrf-in { from { transform: translateY(-10px) scale(.98); } to { transform: none; } }
@keyframes tcrf-spin { to { transform: rotate(360deg); } }
@keyframes tcrf-pulse { 0% { box-shadow: inset 0 0 0 2px var(--tone); } 100% { box-shadow: inset 0 0 0 1px var(--line); } }
@media (prefers-reduced-motion: reduce) {
  .card.enter, .pill.enter, .row.pulse, .spinner { animation: none; }
  .btn svg, .caret, .linkish svg, .more > summary svg { transition: none; }
}
@media (max-width: 600px) {
  .bar { flex-wrap: wrap; padding-left: 14px; }
  .headline { flex-basis: calc(100% - 52px); }
  .actions { margin-left: auto; }
  .chips { padding-left: 14px; }
  .pending, .notice { margin-left: 14px; }
  .row-meta { display: none; }
  .row-body { padding-left: 12px; }
}
`;
})(globalThis);
