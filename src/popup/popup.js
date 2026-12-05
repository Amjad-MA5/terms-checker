(async function () {
  'use strict';
  const TCRF = globalThis.TCRF;
  // Firefox for Android shows the popup full-width, so drop the fixed desktop width there.
  if (/Android/i.test(navigator.userAgent)) document.documentElement.classList.add('is-android');
  const $ = (id) => document.getElementById(id);
  const statusEl = $('status');
  const HOST_ORIGINS = ['http://*/*', 'https://*/*'];

  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    for (const c of children.flat()) if (c != null && c !== false) el.append(c);
    return el;
  }
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let url = null;
  try {
    url = tab && tab.url ? new URL(tab.url) : null;
  } catch (e) {
    url = null;
  }
  const scannable = !!url && (url.protocol === 'https:' || url.protocol === 'http:');
  const settings = await TCRF.getSettings();

  // ── controls ──
  $('enabled').checked = settings.enabled;
  $('enabled').addEventListener('change', async (e) => {
    await TCRF.saveSettings({ enabled: e.target.checked });
    setTimeout(refresh, 150);
  });
  if (scannable) {
    $('site-row').hidden = false;
    $('site').textContent = TCRF.siteKey(url.hostname);
    $('paused').checked = TCRF.isPaused(settings, url.hostname);
    $('paused').addEventListener('change', async (e) => {
      await TCRF.setPaused(url.hostname, e.target.checked);
      setTimeout(refresh, 150);
    });
  }
  $('open-settings').addEventListener('click', (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
    window.close();
  });

  // ── talking to the page ──
  async function ask(msg) {
    try {
      return await chrome.tabs.sendMessage(tab.id, msg);
    } catch (e) {
      return null;
    }
  }

  async function ensureInjected() {
    const st = await ask({ type: 'tcrf:getState' });
    if (st) return st;
    try {
      const files = chrome.runtime.getManifest().content_scripts[0].js;
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files });
    } catch (e) {
      return null;
    }
    return ask({ type: 'tcrf:getState' });
  }

  async function scanNow() {
    const st = await ensureInjected();
    if (!st) {
      render(null, 'This page doesn’t allow extensions to read it.');
      return;
    }
    await ask({ type: 'tcrf:scan' });
    render({ ...st, status: 'scanning' });
    const started = Date.now();
    const poll = async () => {
      const s = await ask({ type: 'tcrf:getState' });
      if (s && s.status === 'done') return render(s);
      if (Date.now() - started > 20000) return render(s);
      setTimeout(poll, 400);
    };
    setTimeout(poll, 400);
  }

  async function hasHostAccess() {
    try {
      return await chrome.permissions.contains({ origins: HOST_ORIGINS });
    } catch (e) {
      return true;
    }
  }

  // ── rendering ──
  function setStatus(level, ...children) {
    if (level) statusEl.dataset.level = level;
    else delete statusEl.dataset.level;
    statusEl.replaceChildren(...children.flat().filter(Boolean));
  }

  function chipList(st) {
    const items = [
      ...st.chips.filter((c) => c.severity !== 'low' && !c.possible).map((c) => h('li', { class: `chip ${c.severity}` }, c.icon, ' ', c.chip)),
      ...st.chips
        .filter((c) => c.possible)
        .map((c) => h('li', { class: `chip ${c.severity} possible`, title: 'Possible: similar meaning, check the wording' }, c.icon, ' ', c.chip, ' ?')),
      ...st.chips.filter((c) => c.severity === 'low' && !c.possible).map((c) => h('li', { class: 'chip low' }, c.icon, ' ', c.chip)),
      ...st.goods.map((g) => h('li', { class: 'chip good' }, g.icon, ' ', g.chip))
    ];
    return items.length ? h('ul', { class: 'chips' }, items) : null;
  }

  function sourcesText(st) {
    const docs = st.sources.filter((s) => !s.isPage);
    const read = docs.filter((s) => s.ok).length;
    if (!docs.length) return 'Checked the text on this page.';
    return `Checked this page and ${plural(read, 'linked document', 'linked documents')}${read < docs.length ? ` (${docs.length - read} couldn’t be read)` : ''}.`;
  }

  function render(st, error) {
    if (!scannable) {
      return setStatus(
        null,
        h('h2', null, 'Nothing to check here'),
        h('p', { class: 'muted' }, 'Red-Flagger works on regular websites. Browser pages and add-on stores are off-limits to extensions.')
      );
    }
    if (!st) {
      return setStatus(
        null,
        h('h2', null, 'Not checked yet'),
        h('p', { class: 'muted' }, error || 'This tab was probably open before Red-Flagger was installed.'),
        error ? null : h('button', { class: 'btn', type: 'button', onclick: scanNow }, 'Scan this page')
      );
    }
    const scanBtn = (label, secondary) =>
      h('button', { class: `btn${secondary ? ' secondary' : ''}`, type: 'button', onclick: scanNow }, label);

    switch (st.status) {
      case 'scanning':
        return setStatus(null, h('h2', null, 'Reading the fine print…'), h('p', { class: 'muted' }, 'This usually takes a second or two.'));
      case 'done': {
        const { high, medium, low } = st.counts;
        const flags = high + medium;
        const title = high
          ? `${plural(high, 'red flag', 'red flags')} found${medium ? `, plus ${medium} to check` : ''}`
          : medium
            ? `${plural(medium, 'thing', 'things')} to check`
            : low
              ? 'Looks fairly standard'
              : st.counts.possible
                ? 'No clear red flags'
                : 'No red flags found';
        return setStatus(
          flags ? st.level : st.counts.low || st.counts.possible ? null : 'none',
          h('h2', null, title),
          h('p', { class: 'muted' }, sourcesText(st)),
          chipList(st),
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: async () => {
                await ask({ type: 'tcrf:show' });
                window.close();
              }
            },
            st.bannerShown ? 'Back to the banner' : 'Show details on the page'
          ),
          scanBtn('Scan again', true)
        );
      }
      case 'paused':
        return setStatus(
          null,
          h('h2', null, 'Paused on this site'),
          h('p', { class: 'muted' }, 'Red-Flagger won’t check this site on its own. You can still scan manually.'),
          scanBtn('Scan this page once')
        );
      case 'disabled':
        return setStatus(
          null,
          h('h2', null, 'Automatic checks are off'),
          h('p', { class: 'muted' }, 'Turn them back on below, or scan this page now.'),
          scanBtn('Scan this page')
        );
      default:
        return setStatus(
          null,
          h('h2', null, 'Not a signup or checkout page'),
          h('p', { class: 'muted' }, 'Red-Flagger checks by itself when you’re about to create an account or pay. You can also check any page, including a Terms page.'),
          scanBtn('Scan this page anyway')
        );
    }
  }

  async function refresh() {
    if (scannable && !(await hasHostAccess())) {
      return setStatus(
        'medium',
        h('h2', null, 'Permission needed'),
        h('p', { class: 'muted' }, 'Red-Flagger needs access to websites to read their fine print. Everything stays on your device.'),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: async () => {
              const granted = await chrome.permissions.request({ origins: HOST_ORIGINS });
              if (granted) chrome.tabs.reload(tab.id);
              window.close();
            }
          },
          'Allow access'
        )
      );
    }
    render(scannable ? await ask({ type: 'tcrf:getState' }) : null);
  }

  refresh();
})();
