(async function () {
  'use strict';
  const TCRF = globalThis.TCRF;
  const $ = (id) => document.getElementById(id);
  const HOST_ORIGINS = ['http://*/*', 'https://*/*'];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const welcome = new URLSearchParams(location.search).has('welcome');

  document.documentElement.classList.add('js');
  document.body.dataset.mode = welcome ? 'welcome' : 'settings';
  document.title = welcome ? 'Welcome to Red-Flagger' : 'Red-Flagger settings';
  const version = chrome.runtime.getManifest().version;
  $('version').textContent = 'v' + version;
  $('aside-version').textContent = 'Version ' + version;

  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.setAttribute('style', v);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) if (c != null && c !== false) el.append(c);
    return el;
  }

  // ───────────────────────── Top bar & scroll reveal ─────────────────────────

  const topbar = $('topbar');
  const onScroll = () => topbar.toggleAttribute('data-scrolled', scrollY > 4);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const revealer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('in');
        revealer.unobserve(e.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px' }
  );
  document.querySelectorAll('.reveal').forEach((el) => revealer.observe(el));

  // Highlight the nav link for the section in view.
  const navLinks = [...document.querySelectorAll('.nav a')];
  const spy = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        for (const a of navLinks) a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + e.target.id));
      }
    },
    { rootMargin: '-45% 0px -50% 0px' }
  );
  ['how', 'flags', 'privacy', 'settings'].forEach((id) => spy.observe($(id)));

  // ───────────────────────── Toasts ─────────────────────────

  function toast(message, action) {
    const toaster = $('toaster');
    const el = h('div', { class: 'toast', role: 'status' }, h('span', null, message));
    let timer;
    const dismiss = () => {
      clearTimeout(timer);
      if (el.hasAttribute('data-leaving')) return;
      el.setAttribute('data-leaving', '');
      setTimeout(() => el.remove(), reduceMotion ? 0 : 200);
    };
    if (action) {
      el.append(
        h('button', { type: 'button', onclick: () => { action.run(); dismiss(); } }, action.label)
      );
    }
    toaster.append(el);
    while (toaster.children.length > 3) toaster.firstElementChild.remove();
    timer = setTimeout(dismiss, action ? 5000 : 2600);
    el.addEventListener('pointerenter', () => clearTimeout(timer));
    el.addEventListener('pointerleave', () => (timer = setTimeout(dismiss, 2000)));
  }

  // ───────────────────────── Segmented control helper ─────────────────────────

  /** Slides `.seg-indicator` under the active item. Width and position are measured, so labels can be any length. */
  function segmented(container, getActive) {
    const indicator = container.querySelector('.seg-indicator');
    const update = () => {
      const active = getActive();
      if (!active) return;
      indicator.style.width = active.offsetWidth + 'px';
      indicator.style.transform = `translateX(${active.offsetLeft}px)`;
    };
    update();
    // Enable the slide only after the first position is painted.
    requestAnimationFrame(() => requestAnimationFrame(() => container.setAttribute('data-ready', '')));
    new ResizeObserver(update).observe(container);
    return update;
  }

  // ───────────────────────── Permission (Firefox may withhold site access) ─────────────────────────

  async function checkPermission() {
    let granted = true;
    try {
      granted = await chrome.permissions.contains({ origins: HOST_ORIGINS });
    } catch (e) {
      /* assume granted */
    }
    $('permission').hidden = granted;
  }
  $('grant').addEventListener('click', async () => {
    try {
      await chrome.permissions.request({ origins: HOST_ORIGINS });
    } catch (e) {
      /* ignore */
    }
    checkPermission();
  });
  checkPermission();

  // ───────────────────────── Live demo ─────────────────────────

  function runDemo() {
    const stage = $('demo-stage');
    const page = $('demo-page');
    const source = { label: 'this page', url: location.href, isPage: true };
    const hits = TCRF.analyzeText($('demo-fine').innerText, source);
    const boxes = TCRF.findPrecheckedBoxes(page);
    if (boxes.length) {
      hits.prechecked = {
        mentions: boxes.length,
        evidence: boxes.map((b) => ({ text: b.label, start: 0, end: b.label.length, source, el: b.el }))
      };
    }
    const report = TCRF.buildReport([{ source, hits }], { showLow: true });
    report.sources = [{ ...source, ok: true }];
    TCRF.banner.hide();
    TCRF.banner.show(report, { kind: 'signup', position: 'top', mount: stage, sources: report.sources });
  }

  if (welcome) {
    // Let the frame settle into view first, then the banner slides in, like on a real page.
    const showcase = document.querySelector('.showcase');
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      setTimeout(runDemo, reduceMotion ? 0 : 650);
    });
    io.observe(showcase);
    $('replay').addEventListener('click', () => {
      TCRF.banner.hide();
      setTimeout(runDemo, reduceMotion ? 0 : 180);
    });
  }

  // ───────────────────────── What it flags (tabs) ─────────────────────────

  const GROUPS = [
    { id: 'money', label: 'Your money', ids: ['auto-renewal', 'trial-converts', 'hard-to-cancel', 'cancel-deadline', 'no-refunds', 'price-changes', 'extra-fees', 'prechecked', 'forfeit'] },
    { id: 'rights', label: 'Your rights', ids: ['arbitration', 'class-action-waiver', 'jury-waiver', 'claim-deadline', 'content-license', 'account-termination', 'terms-can-change', 'liability-limit', 'indemnify'] },
    { id: 'data', label: 'Your data', ids: ['sells-data', 'shares-data', 'ai-training', 'sensitive-data', 'marketing-consent', 'data-retention'] },
    { id: 'good', label: 'Good signs', ids: [] }
  ];
  const SEV_LABEL = { high: 'Watch out', medium: 'Heads up', low: 'Good to know', good: 'Good sign' };
  const rank = (r) => (r.kind === 'good' ? 0 : TCRF.SEVERITY_RANK[r.severity]);

  // Any rule not listed above still shows up (good signs in their tab, others under "Your rights").
  const listed = new Set(GROUPS.flatMap((g) => g.ids));
  for (const r of TCRF.RULES) {
    if (listed.has(r.id)) continue;
    (r.kind === 'good' ? GROUPS[3] : GROUPS[1]).ids.push(r.id);
  }

  const badCount = TCRF.RULES.filter((r) => r.kind !== 'good').length;
  $('flags-title').textContent = `${badCount} traps it watches for, explained like a friend would.`;
  $('aside-rules').textContent = `${badCount} traps`;

  const tabs = $('flag-tabs');
  const panels = $('flag-panels');
  const tabButtons = [];

  GROUPS.forEach((group, gi) => {
    const rules = group.ids
      .map((id) => TCRF.RULES_BY_ID[id])
      .filter(Boolean)
      .sort((a, b) => rank(b) - rank(a));

    const tab = h(
      'button',
      { type: 'button', role: 'tab', id: `tab-${group.id}`, 'aria-controls': `panel-${group.id}`, 'aria-selected': String(gi === 0), tabindex: gi === 0 ? '0' : '-1' },
      group.label,
      h('span', { class: 'tab-count' }, String(rules.length))
    );
    tabButtons.push(tab);
    tabs.append(tab);

    const panel = h(
      'div',
      { role: 'tabpanel', id: `panel-${group.id}`, 'aria-labelledby': `tab-${group.id}`, class: 'rule-grid', hidden: gi !== 0 },
      rules.map((rule, i) => {
        const sev = rule.kind === 'good' ? 'good' : rule.severity;
        return h(
          'article',
          { class: 'rule', style: `--i: ${i}` },
          h(
            'div',
            { class: 'rule-top' },
            h('span', { class: `chip ${sev}` }, h('span', { 'aria-hidden': 'true' }, rule.icon), rule.chip),
            h('span', { class: `sev ${sev}` }, SEV_LABEL[sev])
          ),
          h('h3', null, rule.title),
          rule.explain ? h('p', null, rule.explain) : null
        );
      })
    );
    panels.append(panel);
  });

  const updateTabIndicator = segmented(tabs, () => tabs.querySelector('[aria-selected="true"]'));

  function selectTab(tab, focus) {
    for (const t of tabButtons) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = $(t.getAttribute('aria-controls'));
      panel.hidden = !on;
      if (on) {
        panel.removeAttribute('data-animate');
        void panel.offsetWidth; // restart the stagger
        panel.setAttribute('data-animate', '');
      }
    }
    if (focus) tab.focus();
    updateTabIndicator();
  }

  tabs.addEventListener('click', (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (tab) selectTab(tab);
  });
  tabs.addEventListener('keydown', (e) => {
    const i = tabButtons.indexOf(document.activeElement);
    if (i < 0) return;
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabButtons.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    selectTab(tabButtons[(next + tabButtons.length) % tabButtons.length], true);
  });

  // ───────────────────────── Settings ─────────────────────────

  let settings = await TCRF.getSettings();
  let savedTimer;
  async function save(patch) {
    await TCRF.saveSettings(patch);
    const el = $('saved');
    el.setAttribute('data-show', '');
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => el.removeAttribute('data-show'), 1400);
  }

  for (const key of ['enabled', 'followLinks', 'smartMatching', 'showLow']) {
    const input = $(key);
    input.checked = !!settings[key];
    input.addEventListener('change', () => save({ [key]: input.checked }));
  }

  const positionGroup = $('position');
  for (const radio of positionGroup.querySelectorAll('input')) {
    radio.checked = radio.value === settings.position;
  }
  const updatePosition = segmented(positionGroup, () => positionGroup.querySelector('input:checked')?.parentElement);
  positionGroup.addEventListener('change', (e) => {
    updatePosition();
    save({ position: e.target.value });
  });

  // Paused sites
  function renderPaused() {
    const list = $('paused-list');
    const sites = settings.pausedSites;
    $('paused-empty').hidden = sites.length > 0;
    $('paused-count').textContent = sites.length ? String(sites.length) : '';
    list.replaceChildren(
      ...sites.map((site) =>
        h(
          'li',
          null,
          h('span', { class: 'site-avatar', 'aria-hidden': 'true' }, site.charAt(0)),
          h('span', { class: 'site-name' }, site),
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-ghost',
              'aria-label': `Resume checking ${site}`,
              onclick: (e) => {
                const li = e.currentTarget.closest('li');
                li.setAttribute('data-leaving', '');
                setTimeout(async () => {
                  await TCRF.setPaused(site, false);
                  toast(`Checking ${site} again`, { label: 'Undo', run: () => TCRF.setPaused(site, true) });
                }, reduceMotion ? 0 : 180);
              }
            },
            'Resume'
          )
        )
      )
    );
  }
  renderPaused();

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'sync') return;
    settings = await TCRF.getSettings();
    renderPaused();
    for (const key of ['enabled', 'followLinks', 'smartMatching', 'showLow']) $(key).checked = !!settings[key];
  });

  // ───────────────────────── Saved results (cache) ─────────────────────────

  async function cacheInfo() {
    const all = await chrome.storage.local.get(null);
    const docs = Object.keys(all).filter((k) => k.startsWith('dc:')).length;
    $('cache-info').textContent = docs
      ? `${docs} linked document${docs === 1 ? '' : 's'} remembered for 3 days, so they aren’t downloaded again.`
      : 'Nothing saved right now. Results for linked documents are kept for 3 days at most.';
    $('clear-cache').disabled = !docs;
  }
  $('clear-cache').addEventListener('click', async () => {
    await chrome.storage.local.clear();
    await cacheInfo();
    toast('Saved results cleared');
  });
  cacheInfo();

  // In settings mode, a link like options.html#flags should still land in the right place.
  if (location.hash && $(location.hash.slice(1))) $(location.hash.slice(1)).scrollIntoView();
})();
