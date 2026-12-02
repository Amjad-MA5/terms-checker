/*
 * Shared settings helpers. Loaded by the content script, popup and options page.
 * Everything is stored in the browser's own sync storage — nothing leaves the device
 * except through the browser's built-in settings sync, if the user has it turned on.
 */
(function (root) {
  'use strict';
  const TCRF = root.TCRF || (root.TCRF = {});
  const api = root.chrome;

  const DEFAULTS = Object.freeze({
    enabled: true, // automatically check signup & checkout pages
    followLinks: true, // also read the Terms / Privacy pages the form links to
    smartMatching: true, // also match clauses by meaning, using the on-device model
    showLow: true, // include common "good to know" boilerplate in the details
    position: 'top', // banner position: 'top' | 'bottom'
    pausedSites: [] // hostnames the user switched off
  });

  TCRF.DEFAULT_SETTINGS = DEFAULTS;

  TCRF.getSettings = async function getSettings() {
    try {
      const stored = await api.storage.sync.get(DEFAULTS);
      return {
        ...DEFAULTS,
        ...stored,
        pausedSites: Array.isArray(stored.pausedSites) ? stored.pausedSites : []
      };
    } catch (e) {
      return { ...DEFAULTS, pausedSites: [] };
    }
  };

  TCRF.saveSettings = function saveSettings(patch) {
    return api.storage.sync.set(patch);
  };

  /** "www.Example.com" -> "example.com" */
  TCRF.siteKey = function siteKey(hostname) {
    return String(hostname || '').toLowerCase().replace(/^www\./, '');
  };

  /** A paused "example.com" also covers "shop.example.com". */
  TCRF.isPaused = function isPaused(settings, hostname) {
    const key = TCRF.siteKey(hostname);
    if (!key) return false;
    return (settings.pausedSites || []).some((p) => key === p || key.endsWith('.' + p));
  };

  TCRF.setPaused = async function setPaused(hostname, paused) {
    const key = TCRF.siteKey(hostname);
    if (!key) return;
    const settings = await TCRF.getSettings();
    const list = settings.pausedSites.filter((p) => p !== key);
    if (paused) list.push(key);
    list.sort();
    await TCRF.saveSettings({ pausedSites: list });
  };
})(globalThis);
