/*
 * Content script entry point. Decides when to scan, gathers the text, asks the
 * background worker to download linked Terms/Privacy pages, and shows the banner.
 */
(function () {
  'use strict';
  if (globalThis.__tcrfContentLoaded) return; // guard against double injection
  globalThis.__tcrfContentLoaded = true;

  const TCRF = globalThis.TCRF;
  const api = globalThis.chrome;

  const DOC_TTL = 3 * 24 * 60 * 60 * 1000; // re-read linked documents after 3 days
  const SEEN_TTL = 30 * 24 * 60 * 60 * 1000; // start minimised if the same flags were shown on this site recently
  const MAX_ATTEMPTS = 30;

  let settings = { ...TCRF.DEFAULT_SETTINGS, pausedSites: [] };
  let state = freshState();
  let observer = null;
  let throttle = null;
  let attempts = 0;
  let lastUrl = location.href;
  let scanCounter = 0;

  function freshState() {
    return { status: 'idle', kind: null, mode: null, report: null, sources: [] };
  }

  function safe(fn) {
    try {
      return fn();
    } catch (e) {
      return undefined; // extension was reloaded/updated; this old copy is orphaned
    }
  }

  function autoAllowed() {
    return settings.enabled && !TCRF.isPaused(settings, location.hostname);
  }

  // ───────────────────────── automatic detection ─────────────────────────

  function startAuto() {
    attempts = 0;
    if (!autoAllowed()) {
      state.status = settings.enabled ? 'paused' : 'disabled';
      return;
    }
    state.status = 'idle';
    schedule(500);
    if (!observer && document.body) {
      observer = new MutationObserver(() => schedule(1200));
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  function stopObserving() {
    if (observer) observer.disconnect();
    observer = null;
    clearTimeout(throttle);
    throttle = null;
  }

  /** Throttled (not debounced) so constantly-changing pages still get checked. */
  function schedule(delay) {
    if (throttle || state.status === 'scanning' || state.status === 'done') return;
    throttle = setTimeout(() => {
      throttle = null;
      classify();
    }, delay);
  }

  function classify() {
    if (!autoAllowed() || state.status === 'scanning' || state.status === 'done') return;
    if (++attempts > MAX_ATTEMPTS) {
      stopObserving();
      return;
    }
    const d = TCRF.detectPage(document, location);
    if (d.isTarget) {
      stopObserving();
      scan('auto', d.kind);
    } else {
      state.status = 'not-target';
    }
  }

  // Signup modals often open on click, after we've stopped watching: take one more look.
  document.addEventListener(
    'click',
    () => {
      if (!observer && autoAllowed() && (state.status === 'idle' || state.status === 'not-target')) {
        attempts = Math.min(attempts, MAX_ATTEMPTS - 2);
        schedule(900);
      }
    },
    { capture: true, passive: true }
  );

  // Single-page apps change the URL without reloading.
  setInterval(() => {
    if (location.href === lastUrl) return;
    const prev = new URL(lastUrl);
    lastUrl = location.href;
    const routeChanged =
      prev.pathname !== location.pathname ||
      prev.search !== location.search ||
      prev.hash.startsWith('#/') ||
      location.hash.startsWith('#/') ||
      prev.hash.startsWith('#!') ||
      location.hash.startsWith('#!');
    if (!routeChanged) return;
    scanCounter++; // cancel any scan in flight
    TCRF.banner.hide();
    stopObserving();
    state = freshState();
    sendBadge(null);
    startAuto();
  }, 1000);

  // ───────────────────────── scanning ─────────────────────────

  async function scan(mode, kind) {
    const scanId = ++scanCounter;
    state.status = 'scanning';
    state.mode = mode;
    state.kind = kind || 'page';

    const pageSource = { label: 'this page', url: location.href, isPage: true };
    const pageHits = await analyze(document.body ? document.body.innerText : '', pageSource);
    if (scanId !== scanCounter) return;

    const boxes = TCRF.findPrecheckedBoxes(document);
    if (boxes.length) {
      pageHits.prechecked = {
        mentions: boxes.length,
        evidence: boxes.slice(0, TCRF.MAX_EVIDENCE).map((b) => ({ text: b.label, start: 0, end: b.label.length, source: pageSource, el: b.el }))
      };
    }

    const parts = [{ source: pageSource, hits: pageHits }];
    const sources = [{ ...pageSource, ok: true }];
    state.sources = sources;

    const links = settings.followLinks ? TCRF.findPolicyLinks(document, location) : [];

    // Show what the page itself says straight away, while linked documents load.
    const early = TCRF.buildReport(parts, settings);
    if (links.length && (mode === 'manual' || early.counts.high + early.counts.medium > 0)) {
      render(early, { pending: links.slice(0, 2).map((l) => l.label) });
    }

    const docs = await Promise.all(links.map(loadDoc));
    if (scanId !== scanCounter) return; // page changed meanwhile

    for (const d of docs) {
      sources.push(d.info);
      if (d.hits) parts.push({ source: d.source, hits: d.hits });
    }
    const report = TCRF.buildReport(parts, settings);
    report.sources = sources;
    state.report = report;
    state.status = 'done';
    sendBadge(report);

    const worthShowing = report.counts.high + report.counts.medium > 0;
    if (mode === 'manual' || worthShowing) {
      const minimized = mode === 'auto' && (await seenRecently(report));
      if (scanId !== scanCounter) return;
      render(report, { minimized });
    } else {
      TCRF.banner.hide();
    }
  }

  /**
   * Pattern matching here, plus meaning-based matching in the background worker (which holds the
   * on-device model). If the worker is unavailable, pattern results are still returned.
   */
  async function analyze(text, source) {
    const doc = TCRF.prepareDocument(text);
    const hits = TCRF.matchPatterns(doc, source);
    if (settings.smartMatching !== false && doc.sentences.length) {
      try {
        const res = await api.runtime.sendMessage({ type: 'tcrf:semantic', sentences: doc.sentences.map((s) => s.text) });
        if (res && res.ok) TCRF.addMeaningMatches(hits, doc, res.matches, source);
      } catch (e) {
        /* worker unavailable: patterns only */
      }
    }
    return hits;
  }

  async function loadDoc(link) {
    const source = { label: link.label, url: link.url, isPage: false };
    const key = `dc:${TCRF.RULES_VERSION}:${settings.smartMatching !== false ? 'm' : 'p'}:${link.url}`;
    try {
      const cached = (await api.storage.local.get(key))[key];
      if (cached && Date.now() - cached.ts < DOC_TTL) {
        return { source, hits: cached.ok ? TCRF.withSource(cached.hits, source) : null, info: { ...source, ok: cached.ok } };
      }
    } catch (e) {
      /* storage unavailable: just fetch */
    }

    let res;
    try {
      res = await api.runtime.sendMessage({ type: 'tcrf:fetch', url: link.url });
    } catch (e) {
      res = { ok: false, error: 'unavailable' };
    }

    let ok = false;
    let hits = null;
    if (res && res.ok) {
      const text = TCRF.htmlToText(res.html, res.contentType);
      // Almost no text usually means the page is built by JavaScript and we can't read it.
      if (text.replace(/\s+/g, ' ').trim().length >= 200) {
        hits = await analyze(text, source);
        ok = true;
      }
    }
    const transient = res && /timeout|network|unavailable/.test(res.error || '');
    if (!transient) {
      try {
        await api.storage.local.set({ [key]: { ts: Date.now(), ok, hits: ok ? TCRF.stripSources(hits) : null } });
      } catch (e) {
        /* ignore quota errors */
      }
    }
    return { source, hits, info: { ...source, ok } };
  }

  async function seenRecently(report) {
    const sig = report.findings
      .filter((f) => f.rule.severity !== 'low' && !f.possible)
      .map((f) => f.rule.id)
      .sort()
      .join(',');
    const site = TCRF.siteKey(location.hostname);
    try {
      const { seen = {} } = await api.storage.local.get('seen');
      const prev = seen[site];
      const recent = !!prev && prev.sig === sig && Date.now() - prev.ts < SEEN_TTL;
      seen[site] = { sig, ts: Date.now() };
      const entries = Object.entries(seen)
        .filter(([, v]) => v && Date.now() - v.ts < SEEN_TTL) // forget sites after 30 days (see PRIVACY.md)
        .sort((a, b) => b[1].ts - a[1].ts)
        .slice(0, 300);
      await api.storage.local.set({ seen: Object.fromEntries(entries) });
      return recent;
    } catch (e) {
      return false;
    }
  }

  function render(report, extra = {}) {
    report.sources = report.sources || state.sources;
    TCRF.banner.show(report, {
      kind: state.kind,
      position: settings.position,
      minimized: !!extra.minimized,
      restore: !!extra.restore,
      pending: extra.pending || null,
      sources: report.sources,
      host: TCRF.siteKey(location.hostname),
      onPause: async () => {
        TCRF.banner.hide();
        await TCRF.setPaused(location.hostname, true);
      }
    });
  }

  function sendBadge(report) {
    // Badge matches the banner headline: serious red flags, or else "things to check".
    const msg = report
      ? { type: 'tcrf:badge', count: report.counts.high || report.counts.medium, level: report.level }
      : { type: 'tcrf:badge', count: 0, level: 'clear' };
    safe(() => api.runtime.sendMessage(msg).catch(() => {}));
  }

  // ───────────────────────── popup messages ─────────────────────────

  function publicState() {
    const r = state.report;
    return {
      status: state.status,
      kind: state.kind,
      level: r ? r.level : null,
      counts: r ? r.counts : null,
      chips: r ? r.findings.map((f) => ({ icon: f.rule.icon, chip: f.rule.chip, severity: f.rule.severity, possible: !!f.possible })) : [],
      goods: r ? r.goods.filter((g) => !g.possible).map((g) => ({ icon: g.rule.icon, chip: g.rule.chip })) : [],
      sources: (r ? r.sources : state.sources || []).map((s) => ({ label: s.label, ok: s.ok, isPage: !!s.isPage })),
      host: TCRF.siteKey(location.hostname),
      paused: TCRF.isPaused(settings, location.hostname),
      enabled: settings.enabled,
      bannerShown: TCRF.banner.isShown()
    };
  }

  api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.type === 'tcrf:getState') {
      sendResponse(publicState());
    } else if (msg.type === 'tcrf:scan') {
      stopObserving();
      const d = TCRF.detectPage(document, location);
      scan('manual', d.isTarget ? d.kind : 'page');
      sendResponse({ ok: true });
    } else if (msg.type === 'tcrf:show') {
      if (state.report) render(state.report, { restore: true });
      sendResponse({ ok: !!state.report });
    }
  });

  api.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    const wasAllowed = autoAllowed();
    for (const [k, v] of Object.entries(changes)) {
      if (k in TCRF.DEFAULT_SETTINGS) settings[k] = v.newValue === undefined ? TCRF.DEFAULT_SETTINGS[k] : v.newValue;
    }
    if (!Array.isArray(settings.pausedSites)) settings.pausedSites = [];
    const nowAllowed = autoAllowed();
    if (wasAllowed && !nowAllowed) {
      stopObserving();
      if (state.mode !== 'manual') {
        TCRF.banner.hide();
        state.status = settings.enabled ? 'paused' : 'disabled';
      }
    } else if (!wasAllowed && nowAllowed && state.status !== 'done') {
      startAuto();
    }
  });

  // ───────────────────────── go ─────────────────────────

  (async function init() {
    settings = await TCRF.getSettings();
    sendBadge(null);
    startAuto();
  })();
})();
