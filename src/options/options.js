(async function () {
  'use strict';
  const TCRF = globalThis.TCRF;
  const $ = (id) => document.getElementById(id);
  const HOST_ORIGINS = ['http://*/*', 'https://*/*'];
  const SEV_LABEL = { high: 'Watch out', medium: 'Heads up', low: 'Good to know', good: 'Good sign' };

  $('version').textContent = chrome.runtime.getManifest().version;
  if (new URLSearchParams(location.search).get('welcome')) $('welcome').hidden = false;

  // ── permission (Firefox may ask the user to grant website access separately) ──
  async function checkPermission() {
    let granted = true;
    try {
      granted = await chrome.permissions.contains({ origins: HOST_ORIGINS });
    } catch (e) {
      /* older browsers: assume granted */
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

  // ── settings ──
  let settings = await TCRF.getSettings();

  for (const key of ['enabled', 'followLinks', 'showLow']) {
    const input = $(key);
    input.checked = !!settings[key];
    input.addEventListener('change', () => TCRF.saveSettings({ [key]: input.checked }));
  }
  for (const radio of document.querySelectorAll('input[name="position"]')) {
    radio.checked = radio.value === settings.position;
    radio.addEventListener('change', () => radio.checked && TCRF.saveSettings({ position: radio.value }));
  }

  function renderPaused() {
    const list = $('paused-list');
    list.replaceChildren();
    $('paused-empty').hidden = settings.pausedSites.length > 0;
    for (const site of settings.pausedSites) {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = site;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Resume';
      btn.setAttribute('aria-label', `Resume checking ${site}`);
      btn.addEventListener('click', () => TCRF.setPaused(site, false));
      li.append(name, btn);
      list.append(li);
    }
  }
  renderPaused();

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'sync') return;
    settings = await TCRF.getSettings();
    renderPaused();
  });

  // ── what gets flagged ──
  const rules = [...TCRF.RULES].sort((a, b) => {
    const rank = (r) => (r.kind === 'good' ? 0 : TCRF.SEVERITY_RANK[r.severity]);
    return rank(b) - rank(a);
  });
  for (const rule of rules) {
    const sev = rule.kind === 'good' ? 'good' : rule.severity;
    const el = document.createElement('div');
    el.className = `rule ${sev}`;
    const icon = document.createElement('span');
    icon.className = 'icon';
    icon.textContent = rule.icon;
    const text = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = rule.chip;
    const sub = document.createElement('small');
    sub.textContent = `${SEV_LABEL[sev]} · ${rule.title}`;
    text.append(title, sub);
    el.append(icon, text);
    $('rule-list').append(el);
  }

  // ── cache ──
  async function cacheInfo() {
    const all = await chrome.storage.local.get(null);
    const docs = Object.keys(all).filter((k) => k.startsWith('dc:')).length;
    $('cache-info').textContent = docs
      ? `${docs} linked document${docs === 1 ? '' : 's'} remembered for 3 days, so they aren’t downloaded again.`
      : 'Nothing saved right now.';
  }
  $('clear-cache').addEventListener('click', async () => {
    await chrome.storage.local.clear();
    cacheInfo();
  });
  cacheInfo();
})();
