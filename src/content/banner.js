/*
 * The on-page banner. Rendered inside a closed Shadow DOM so the website's CSS can't
 * break it and the website's scripts can't read it. All text from web pages is inserted
 * with textContent / text nodes — never as HTML.
 */
(function (root) {
  'use strict';
  const TCRF = root.TCRF || (root.TCRF = {});

  const SEV_LABEL = { high: 'Watch out', medium: 'Heads up', low: 'Good to know' };
  const MAX_CHIPS = 6;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  let host = null;
  let shadow = null;
  let current = null; // { report, opts }
  let expanded = false;
  let minimized = false;
  let noticeTimer = null;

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

  function svg(paths, size = 20, extra = {}) {
    const el = document.createElementNS(SVG_NS, 'svg');
    el.setAttribute('viewBox', '0 0 24 24');
    el.setAttribute('width', size);
    el.setAttribute('height', size);
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('focusable', 'false');
    for (const p of paths) {
      const path = document.createElementNS(SVG_NS, 'path');
      for (const [k, v] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...extra, ...p })) {
        path.setAttribute(k, v);
      }
      el.append(path);
    }
    return el;
  }

  const SHIELD = 'M12 2.8 4.6 5.6v5.8c0 4.6 3.1 8.6 7.4 9.9 4.3-1.3 7.4-5.3 7.4-9.9V5.6L12 2.8z';
  const icons = {
    shield: (level, size) =>
      svg(
        level === 'none'
          ? [{ d: SHIELD }, { d: 'M8.8 12.2l2.2 2.2 4.4-4.6' }]
          : [{ d: SHIELD }, { d: 'M12 8v4.6' }, { d: 'M12 16.2h.01', 'stroke-width': 2.6 }],
        size
      ),
    close: () => svg([{ d: 'M6 6l12 12M18 6 6 18' }], 18),
    minimize: () => svg([{ d: 'M5 12h14' }], 18),
    chevron: (up) => svg([{ d: up ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6' }], 16),
    external: () => svg([{ d: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5' }], 13)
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
    style.setProperty('outline', '3px solid #F04438', 'important');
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

  function headline(report, opts) {
    const { high, medium, low } = report.counts;
    const possibleFlags = report.findings.filter((f) => f.possible && f.rule.severity !== 'low').length;
    const andPossible = possibleFlags ? `, and ${plural(possibleFlags, 'possible issue', 'possible issues')}` : '';
    const when = opts.kind === 'checkout' ? 'before you pay' : opts.kind === 'signup' ? 'before you sign up' : 'in this fine print';
    if (high) {
      return {
        title: `Watch out: ${plural(high, 'red flag', 'red flags')} ${when}`,
        sub: medium
          ? `Plus ${plural(medium, 'more thing', 'more things')} worth checking${andPossible}. Here’s what it all means, in plain English.`
          : possibleFlags
            ? `Plus ${plural(possibleFlags, 'possible issue', 'possible issues')}. Here’s what it all means, in plain English.`
            : 'Here’s what you’d be agreeing to, in plain English.'
      };
    }
    if (medium) {
      const extra = possibleFlags ? ` (plus ${plural(possibleFlags, 'possible issue', 'possible issues')})` : '';
      return { title: `Heads up: ${plural(medium, 'thing', 'things')} to check ${when}`, sub: `Nothing alarming, but worth a quick look before you agree${extra}.` };
    }
    if (low) return { title: 'Looks fairly standard', sub: `${plural(low, 'common clause', 'common clauses')} worth knowing about.` };
    const possible = report.counts.possible || 0;
    if (possible) return { title: 'No clear red flags', sub: `But ${plural(possible, 'sentence reads', 'sentences read')} like one. Worth a quick look.` };
    return { title: 'No red flags found', sub: 'We didn’t spot any of the usual traps. It’s still worth skimming the key terms.' };
  }

  function chipFor(item, onClick) {
    const sev = item.rule.kind === 'good' ? 'good' : item.rule.severity;
    return h(
      'button',
      {
        class: `chip ${sev}${item.possible ? ' possible' : ''}`,
        type: 'button',
        onclick: onClick,
        title: item.possible ? `Possible: ${item.rule.title} (similar meaning, check the wording)` : item.rule.title
      },
      h('span', { class: 'chip-icon', 'aria-hidden': 'true' }, item.rule.icon),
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
        h('span', null, 'On this page'),
        how,
        h('button', { class: 'linkish', type: 'button', onclick: () => showMe(ev) }, 'Show me')
      ];
    }
    if (src.url) {
      return [
        h(
          'span',
          null,
          'From the ',
          h('a', { href: fragmentUrl(src.url, ev), target: '_blank', rel: 'noopener noreferrer', title: 'Opens the document at this sentence' }, src.label || 'linked document', ' ', icons.external())
        ),
        how
      ];
    }
    return [h('span', null, 'In the fine print'), how];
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

  function findingCard(item) {
    const { rule } = item;
    const sev = rule.kind === 'good' ? 'good' : rule.severity;
    const [first, ...rest] = item.evidence;
    const more = Math.max(rest.length, (item.mentions || 0) - 1);
    return h(
      'article',
      { class: `finding ${sev}${item.possible ? ' possible' : ''}`, id: `f-${rule.id}`, tabindex: '-1' },
      h(
        'div',
        { class: 'f-head' },
        h('span', { class: 'f-icon', 'aria-hidden': 'true' }, rule.icon),
        h('h3', { class: 'f-title' }, rule.title),
        item.possible
          ? h('span', { class: 'sev possible' }, 'Possible')
          : rule.kind === 'good'
            ? null
            : h('span', { class: `sev ${sev}` }, SEV_LABEL[sev])
      ),
      rule.explain ? h('p', { class: 'f-explain' }, rule.explain) : null,
      rule.tip ? h('p', { class: 'f-tip' }, h('strong', null, 'What you can do: '), rule.tip) : null,
      first ? quote(first) : null,
      rest.length
        ? h('details', { class: 'more' }, h('summary', null, `${plural(more, 'more mention', 'more mentions')}`), rest.map(quote))
        : more > 0
          ? h('p', { class: 'more-note' }, `Mentioned ${plural(more, 'more time', 'more times')} in the fine print.`)
          : null
    );
  }

  function sourcesLine(sources) {
    const parts = [];
    for (const s of sources || []) {
      if (s.isPage) parts.push(h('span', { class: 'src ok' }, 'this page'));
      else if (s.ok) parts.push(h('a', { class: 'src ok', href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.label));
      else
        parts.push(
          h('a', { class: 'src fail', href: s.url, target: '_blank', rel: 'noopener noreferrer', title: 'This page couldn’t be read automatically. Open it to check yourself.' }, s.label, ' (couldn’t read)')
        );
    }
    return parts.length ? h('p', { class: 'checked' }, h('strong', null, 'Checked: '), parts.flatMap((p, i) => (i ? [', ', p] : [p]))) : null;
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

    const openTo = (id) => () => {
      expanded = true;
      draw();
      const panel = shadow.querySelector('.panel');
      const target = shadow.getElementById(`f-${id}`);
      if (panel && target) {
        panel.scrollTop = Math.max(0, target.offsetTop - 8);
        target.classList.add('pulse');
        target.focus({ preventScroll: true });
      }
    };

    // Keep the banner glanceable: the most serious items as chips, the rest behind "+N more".
    // Confirmed red flags come first; "possible" ones only fill spare room.
    const chipItems = [...flagItems, ...possibleFlags];
    const shown = chipItems.slice(0, MAX_CHIPS);
    const hidden = chipItems.slice(MAX_CHIPS);
    const moreChip = hidden.length
      ? h('button', { class: 'chip low', type: 'button', onclick: openTo(hidden[0].rule.id) }, `+${hidden.length} more`)
      : lowItems.length
        ? h('button', { class: 'chip low', type: 'button', onclick: openTo(lowItems[0].rule.id) }, `+${lowItems.length} minor`)
        : null;
    const chips = h(
      'div',
      { class: 'chips' },
      shown.map((f) => chipFor(f, openTo(f.rule.id))),
      moreChip,
      confirmedGoods.slice(0, 2).map((g) => chipFor(g, openTo(g.rule.id)))
    );

    const pending = opts.pending && opts.pending.length
      ? h('p', { class: 'pending' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), `Reading the ${opts.pending.join(' and ')}…`)
      : null;

    const panel = expanded
      ? h(
          'div',
          { class: 'panel', id: 'tcrf-panel' },
          flagItems.length ? h('div', { class: 'list' }, flagItems.map(findingCard)) : null,
          possibleItems.length
            ? [
                h('h4', { class: 'section' }, 'Possible issues'),
                h('p', { class: 'section-note' }, 'These sentences mean something similar, but aren’t worded the usual way. Read the quote to decide.'),
                h('div', { class: 'list' }, possibleItems.map(findingCard))
              ]
            : null,
          lowItems.length
            ? [h('h4', { class: 'section' }, 'Common fine print, good to know'), h('div', { class: 'list' }, lowItems.map(findingCard))]
            : null,
          report.goods.length
            ? [h('h4', { class: 'section' }, 'Good signs'), h('div', { class: 'list' }, report.goods.map(findingCard))]
            : null,
          h(
            'footer',
            { class: 'foot' },
            sourcesLine(opts.sources),
            h(
              'div',
              { class: 'foot-row' },
              h('span', { class: 'disclaimer' }, 'Automated plain-English check by Red-Flagger, not legal advice.'),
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
      { class: 'card', 'data-level': level, role: 'region', 'aria-label': 'Fine print check by Terms & Conditions Red-Flagger' },
      h(
        'div',
        { class: 'bar' },
        h('div', { class: 'shield', 'aria-hidden': 'true' }, icons.shield(level, 22)),
        h('div', { class: 'headline' }, h('p', { class: 'title' }, title), h('p', { class: 'sub' }, sub)),
        h(
          'div',
          { class: 'actions' },
          h(
            'button',
            { class: 'btn', type: 'button', 'aria-expanded': String(expanded), 'aria-controls': 'tcrf-panel', onclick: toggle },
            expanded ? 'Hide details' : 'See details',
            icons.chevron(expanded)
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
      icons.shield(level, 18),
      h('span', null, label)
    );
  }

  function draw() {
    if (!current) return;
    ensureHost(current.opts.position, current.opts.mount);
    const style = h('style', null, CSS);
    shadow.replaceChildren(style, minimized ? renderPill() : renderCard());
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
    draw();
  }

  function restore() {
    minimized = false;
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
    } else if (opts && opts.restore) {
      minimized = false; // asked for from the toolbar: bring it back fully
    }
    draw();
  }

  function hide() {
    if (host) host.remove();
    current = null;
    expanded = false;
    minimized = false;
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
  --bg: #ffffff; --fg: #101828; --muted: #475467; --line: #e4e7ec; --soft: #f8f9fb; --link: #175cd3; --mark: #fef0c7;
  --high: #b42318; --high-bg: #fef3f2; --high-line: #fecdca; --high-accent: #d92d20;
  --medium: #b54708; --medium-bg: #fffaeb; --medium-line: #fedf89; --medium-accent: #f79009;
  --low: #344054; --low-bg: #f2f4f7; --low-line: #d0d5dd; --low-accent: #667085;
  --good: #067647; --good-bg: #ecfdf3; --good-line: #abefc6; --good-accent: #17b26a;
  --accent: var(--high-accent); --accent-fg: var(--high); --accent-bg: var(--high-bg);
  font: 400 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Color Emoji", "Segoe UI Emoji", sans-serif;
  color: var(--fg);
  color-scheme: light; /* always the light design, even on dark websites */
  -webkit-font-smoothing: antialiased;
  letter-spacing: normal; text-transform: none; text-align: left;
}
[data-level="medium"] { --accent: var(--medium-accent); --accent-fg: var(--medium); --accent-bg: var(--medium-bg); }
[data-level="low"] { --accent: var(--low-accent); --accent-fg: var(--low); --accent-bg: var(--low-bg); }
[data-level="none"] { --accent: var(--good-accent); --accent-fg: var(--good); --accent-bg: var(--good-bg); }

.card {
  pointer-events: auto;
  width: min(760px, 100%);
  max-height: var(--tcrf-card-max, calc(100vh - 24px));
  display: flex; flex-direction: column;
  background: var(--bg);
  border: 1px solid var(--line);
  border-top: 4px solid var(--accent);
  border-radius: 14px;
  box-shadow: 0 16px 40px -8px rgba(16, 24, 40, .22), 0 4px 10px -4px rgba(16, 24, 40, .10);
  overflow: hidden;
  animation: tcrf-in .28s cubic-bezier(.2, .8, .2, 1);
}
.bar { display: flex; align-items: center; gap: 12px; padding: 12px 10px 10px 14px; }
.shield {
  flex: none; width: 40px; height: 40px; border-radius: 11px;
  display: grid; place-items: center;
  background: var(--accent-bg); color: var(--accent-fg);
}
.headline { flex: 1; min-width: 0; }
.title { margin: 0; font-size: 15.5px; font-weight: 650; line-height: 1.3; color: var(--fg); }
.sub { margin: 2px 0 0; font-size: 13px; color: var(--muted); }
.actions { display: flex; align-items: center; gap: 2px; flex: none; }
button { font: inherit; color: inherit; }
.btn {
  display: inline-flex; align-items: center; gap: 4px;
  font-size: 13px; font-weight: 600; line-height: 1;
  padding: 8px 10px 8px 12px; margin-right: 4px;
  border-radius: 8px; border: 1px solid var(--line);
  background: var(--bg); color: var(--fg); cursor: pointer;
}
.btn:hover { background: var(--soft); }
.icon-btn {
  width: 32px; height: 32px; display: grid; place-items: center;
  border: 0; border-radius: 8px; background: transparent; color: var(--muted); cursor: pointer;
}
.icon-btn:hover { background: var(--soft); color: var(--fg); }
button:focus-visible, a:focus-visible, summary:focus-visible { outline: 2px solid var(--link); outline-offset: 2px; }

.chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 14px 12px 66px; margin: 0; }
.chip {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 13px; font-weight: 600; line-height: 1.2;
  padding: 5px 10px 5px 8px; border-radius: 999px; border: 1px solid; cursor: pointer;
  transition: transform .12s ease, box-shadow .12s ease;
}
.chip:hover { transform: translateY(-1px); box-shadow: 0 2px 6px -2px rgba(16, 24, 40, .25); }
.chip-icon { font-size: 14px; line-height: 1; }
.chip.high { color: var(--high); background: var(--high-bg); border-color: var(--high-line); }
.chip.medium { color: var(--medium); background: var(--medium-bg); border-color: var(--medium-line); }
.chip.low { color: var(--low); background: var(--low-bg); border-color: var(--low-line); padding-left: 10px; }
.chip.good { color: var(--good); background: var(--good-bg); border-color: var(--good-line); }
/* Found by meaning only: same colour family, but lighter and dashed, with a "?" */
.chip.possible { background: var(--bg); border-style: dashed; }
.chip-q {
  display: inline-grid; place-items: center; width: 15px; height: 15px; margin-left: -1px;
  border-radius: 50%; border: 1px dashed currentColor; font-size: 10px; font-weight: 700; line-height: 1;
}
.section-note { margin: 4px 14px 0; font-size: 12.5px; color: var(--muted); }
.sev.possible { color: var(--low); background: var(--bg); border: 1px dashed var(--low-line); }
.finding.possible { border-left-style: dashed; }
.how {
  padding: 1px 7px; border-radius: 999px; border: 1px dashed var(--low-line);
  font-size: 11px; font-weight: 600; color: var(--low); cursor: help;
}

.pending { display: flex; align-items: center; gap: 8px; margin: -4px 14px 10px 66px; font-size: 12.5px; color: var(--muted); }
.spinner { width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--muted); animation: tcrf-spin .8s linear infinite; }
.notice { display: none; margin: -4px 14px 10px 66px; font-size: 12.5px; color: var(--muted); }
.notice.show { display: block; }

.panel {
  position: relative;
  border-top: 1px solid var(--line);
  background: var(--soft);
  overflow: auto;
  overscroll-behavior: contain;
  max-height: var(--tcrf-panel-max, min(62vh, 560px));
}
.list { display: grid; gap: 8px; padding: 10px 12px; }
.section { margin: 6px 14px -2px; font-size: 11.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
.finding {
  --sev: var(--low-accent);
  background: var(--bg); border: 1px solid var(--line); border-left: 4px solid var(--sev);
  border-radius: 10px; padding: 12px 14px;
  outline: none;
}
.finding.high { --sev: var(--high-accent); }
.finding.medium { --sev: var(--medium-accent); }
.finding.good { --sev: var(--good-accent); }
.finding.pulse { animation: tcrf-pulse 1.2s ease-out; }
.f-head { display: flex; align-items: center; gap: 8px; }
.f-icon { font-size: 18px; line-height: 1; }
.f-title { flex: 1; margin: 0; font-size: 14.5px; font-weight: 650; line-height: 1.3; color: var(--fg); }
.sev { flex: none; font-size: 10.5px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; padding: 3px 8px; border-radius: 999px; }
.sev.high { color: var(--high); background: var(--high-bg); }
.sev.medium { color: var(--medium); background: var(--medium-bg); }
.sev.low { color: var(--low); background: var(--low-bg); }
.f-explain { margin: 6px 0 0 26px; color: var(--fg); }
.f-tip { margin: 6px 0 0 26px; color: var(--muted); font-size: 13px; }
.f-tip strong { color: var(--fg); font-weight: 600; }
.quote { margin: 10px 0 0 26px; padding: 8px 10px; border-radius: 8px; background: var(--soft); border: 1px solid var(--line); }
.quote blockquote { margin: 0; font-size: 12.5px; line-height: 1.5; color: var(--muted); overflow-wrap: anywhere; }
mark { background: var(--mark); color: var(--fg); padding: 0 2px; border-radius: 3px; }
.quote figcaption { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 6px; font-size: 12px; color: var(--muted); }
a { color: var(--link); text-decoration: underline; text-underline-offset: 2px; }
a svg { vertical-align: -1px; }
.linkish { padding: 0; border: 0; background: none; color: var(--link); font-size: inherit; font-weight: 600; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
.more { margin: 8px 0 0 26px; font-size: 12.5px; color: var(--muted); }
.more summary { cursor: pointer; font-weight: 600; }
.more .quote { margin-left: 0; }
.more-note { margin: 6px 0 0 26px; font-size: 12px; color: var(--muted); }

.foot { padding: 4px 14px 14px; font-size: 12px; color: var(--muted); }
.checked { margin: 0 0 6px; }
.checked strong { font-weight: 600; color: var(--fg); }
.src.fail { color: var(--muted); }
.foot-row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 16px; }

.pill {
  pointer-events: auto;
  display: inline-flex; align-items: center; gap: 8px;
  padding: 9px 14px 9px 10px; border-radius: 999px; border: 0;
  background: var(--accent); color: #fff;
  font-size: 13.5px; font-weight: 700; cursor: pointer;
  box-shadow: 0 10px 24px -6px rgba(16, 24, 40, .35);
  animation: tcrf-in .2s ease-out;
}
.pill:hover { filter: brightness(1.06); }

/* Slide only, never fade: the banner must be visible even if animations don't run. */
@keyframes tcrf-in { from { transform: translateY(-8px) scale(.985); } to { transform: none; } }
@keyframes tcrf-spin { to { transform: rotate(360deg); } }
@keyframes tcrf-pulse { 0% { box-shadow: 0 0 0 0 var(--sev); } 100% { box-shadow: 0 0 0 8px transparent; } }
@media (prefers-reduced-motion: reduce) { .card, .pill, .finding.pulse, .spinner { animation: none; } .chip { transition: none; } }
@media (max-width: 600px) {
  .bar { flex-wrap: wrap; }
  .headline { flex-basis: calc(100% - 60px); }
  .actions { margin-left: auto; }
  .chips, .pending, .notice { padding-left: 14px; margin-left: 0; }
  .pending, .notice { margin-left: 14px; }
  .f-explain, .f-tip, .quote, .more, .more-note { margin-left: 0; }
}
`;
})(globalThis);
