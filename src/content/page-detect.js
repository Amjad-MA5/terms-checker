/*
 * Works out whether the current page is a signup or checkout page, finds links to
 * the Terms / Privacy / Billing documents, and spots pre-ticked boxes.
 * Uses only cheap DOM queries so it can run on every page without slowing it down.
 */
(function (root) {
  'use strict';
  const TCRF = root.TCRF || (root.TCRF = {});

  const SIGNUP_URL = new Set([
    'signup', 'register', 'registration', 'join', 'enroll', 'enrol', 'onboarding', 'createaccount',
    'newaccount', 'getstarted', 'starttrial', 'freetrial', 'trial', 'signupflow', 'createprofile'
  ]);
  const CHECKOUT_URL = new Set([
    'checkout', 'cart', 'basket', 'bag', 'payment', 'payments', 'billing', 'purchase', 'placeorder', 'pay',
    'buy', 'upgrade', 'plans', 'pricing', 'subscribe', 'subscription', 'membership', 'renew', 'order', 'booking', 'reserve'
  ]);

  const SIGNUP_BTN =
    /^(?:sign ?up|create (?:an |my |your |a |free )?(?:account|profile)|register|join(?: now| free| for free| us| today)?|get started|start (?:my |your )?(?:free )?trial|try (?:it )?(?:for )?free|sign up (?:with|for|free)|continue with email|open (?:an |my )?account)\b/i;
  const CHECKOUT_BTN =
    /^(?:place (?:my |your |the )?order|complete (?:my |your )?(?:purchase|order|payment|checkout|booking)|(?:buy|order|checkout|check out)(?: now)?$|pay(?: now| securely| (?:US|CA|AU)?[$€£]\s?[\d.,]+(?:\s?\/\s?\w+)?)?$|confirm (?:and pay|& pay|payment|purchase|order|subscription|booking)|subscribe(?: now| today)?|start (?:my |your )?(?:subscription|membership|plan)|proceed to (?:checkout|payment)|submit (?:order|payment)|upgrade(?: now| to)?|continue to (?:payment|checkout)|book now|reserve now|start (?:free )?trial)/i;
  const LOGIN_BTN = /^(?:log ?in|sign ?in|continue|next)$/i;
  const CONSENT =
    /\bby (?:clicking|tapping|signing|creating|continuing|registering|subscribing|joining|placing|completing|submitting|checking|proceeding|starting|selecting|confirming|pressing|purchasing|ordering|booking)\b.{0,160}?\b(?:agree|accept|consent|acknowledge)|\bI (?:have read and )?(?:agree|accept)\b.{0,80}?\b(?:terms|conditions|privacy|policy)/i;

  const CARD_FIELDS = [
    'input[autocomplete="cc-number"]', 'input[autocomplete="cc-exp"]', 'input[autocomplete="cc-csc"]',
    'input[name*="cardnumber" i]', 'input[id*="cardnumber" i]', 'input[name*="card_number" i]',
    'input[name*="card-number" i]', 'input[data-elements-stable-field-name="cardNumber"]',
    'iframe[src*="js.stripe.com"]', 'iframe[name^="__privateStripeFrame"]', 'iframe[src*="braintreegateway"]',
    'iframe[src*="adyen"]', 'iframe[src*="paypal.com"]', 'iframe[src*="checkout.com"]', 'iframe[src*="squareup"]',
    'iframe[src*="recurly"]', 'iframe[src*="chargebee"]', 'iframe[src*="klarna"]', 'iframe[src*="paddle"]'
  ].join(',');

  const FOOTER = 'footer, [role="contentinfo"]';

  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

  /** A lone "Subscribe" next to a single email box is a newsletter, not a purchase. */
  function isNewsletterButton(el, text) {
    if (!/^subscribe/i.test(text)) return false;
    const form = el.closest('form') || (el.parentElement && el.parentElement.parentElement);
    if (!form) return false;
    if (form.querySelector('input[type="password"]') || form.querySelector(CARD_FIELDS)) return false;
    const inputs = form.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="submit"]):not([type="button"])');
    return inputs.length <= 2 && !!form.querySelector('input[type="email"], input[name*="email" i], input[autocomplete="email"]');
  }

  function hasConsentNear(doc, intentEls) {
    const forms = [...doc.querySelectorAll('form')].filter((f) => !f.closest(FOOTER)).slice(0, 10);
    for (const form of forms) {
      const text = form.textContent || '';
      if (text.length < 8000 && CONSENT.test(text)) return true;
    }
    for (const el of intentEls.slice(0, 8)) {
      let node = el;
      for (let depth = 0; depth < 6 && node; depth++) {
        const text = node.textContent || '';
        if (text.length > 5000) break;
        if (CONSENT.test(text)) return true;
        node = node.parentElement;
      }
    }
    return false;
  }

  function urlTokens(loc) {
    return (loc.pathname + ' ' + loc.hash + ' ' + loc.search)
      .toLowerCase()
      .replace(/[-_]/g, '')
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  }

  function buttonText(el) {
    if (el.tagName === 'INPUT') return clean(el.value || el.getAttribute('aria-label'));
    return clean(el.getAttribute('aria-label') || el.textContent).slice(0, 60);
  }

  /**
   * @returns {{isTarget:boolean, kind:'signup'|'checkout', score:number, signals:string[]}}
   */
  function detectPage(doc, loc) {
    const signals = [];
    let signup = 0;
    let checkout = 0;
    let support = 0;

    const tokens = urlTokens(loc || doc.location);
    if (tokens.some((t) => SIGNUP_URL.has(t))) { signup += 2; signals.push('url:signup'); }
    if (tokens.some((t) => CHECKOUT_URL.has(t))) { checkout += 2; signals.push('url:checkout'); }

    if (doc.querySelector('input[autocomplete="new-password"]')) { signup += 3; signals.push('new-password'); }
    else if (doc.querySelectorAll('input[type="password"]').length >= 2) { signup += 2; signals.push('confirm-password'); }

    let signupBtn = 0;
    let checkoutBtn = 0;
    let loginBtn = false;
    const intentEls = [];
    const buttons = doc.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"], a');
    const limit = Math.min(buttons.length, 600);
    for (let i = 0; i < limit; i++) {
      const el = buttons[i];
      const text = buttonText(el);
      if (!text || text.length > 50) continue;
      if (el.closest(FOOTER)) continue; // site-wide footers aren't the page's purpose
      const weight = el.tagName === 'A' && el.getAttribute('role') !== 'button' ? 1 : 3;
      if (SIGNUP_BTN.test(text)) {
        if (weight === 3) intentEls.push(el);
        signupBtn = Math.max(signupBtn, weight);
      }
      if (CHECKOUT_BTN.test(text) && !isNewsletterButton(el, text)) {
        if (weight === 3) intentEls.push(el);
        checkoutBtn = Math.max(checkoutBtn, weight);
      }
      if (weight === 3 && LOGIN_BTN.test(text)) loginBtn = true;
    }
    if (signupBtn) { signup += signupBtn; signals.push('button:signup'); }
    if (checkoutBtn) { checkout += checkoutBtn; signals.push('button:checkout'); }

    if (doc.querySelector(CARD_FIELDS)) { checkout += 4; signals.push('card-fields'); }

    if (doc.querySelector('input[type="email"], input[autocomplete="email"], input[name*="email" i]')) {
      support += 1;
      signals.push('email');
    }

    // "By clicking Sign up you agree to…" — only counts when it sits near the real form/button,
    // not in a newsletter box in the footer.
    if (hasConsentNear(doc, intentEls)) { support += 3; signals.push('consent-text'); }

    const intent = Math.max(signup, checkout);
    const kind = checkout >= signup && checkout > 0 ? 'checkout' : 'signup';
    const score = intent + support;
    // A plain login page has a password box and a "Sign in" button but no signup/checkout intent.
    const isTarget = intent >= 3 && score >= 5 && !(loginBtn && !signupBtn && !checkoutBtn && intent < 4);
    return { isTarget, kind, score, signals };
  }

  // ───────────────────────── Linked policy documents ─────────────────────────

  const TERMS_TEXT =
    /\b(?:terms|t\s?&\s?cs?|tos|conditions|user agreement|service agreement|subscription agreement|customer agreement|membership agreement|eula|licen[cs]e agreement|legal terms)\b/i;
  const BILLING_TEXT =
    /\b(?:subscription|billing|auto-?renew\w*|renewal|refund|return|cancell?ation|payment|membership)s? (?:terms|policy|policies|conditions|details|information|agreement)\b/i;
  const PRIVACY_TEXT = /\bprivacy\b|\bdata (?:policy|protection|use policy)\b/i;
  const POLICY_HREF = /(?:terms|tos\b|conditions|legal|eula|user-?agreement|privacy|refund|cancell?ation|billing|subscription-?terms)/i;
  const SKIP_TEXT = /\bcookie|do not sell|your privacy choices|accessibility|sitemap/i;
  const DEFAULT_LABEL = { terms: 'Terms of Service', privacy: 'Privacy Policy', billing: 'Billing & Refund Policy' };
  const CONSENT_NEAR = /\b(?:agree|accept|consent|acknowledge)/i;

  /**
   * Find the most relevant Terms / Privacy / Billing links on the page.
   * @returns {Array<{url:string,label:string,type:string,score:number}>}
   */
  function findPolicyLinks(doc, loc, max = 4) {
    const here = new URL(loc.href);
    here.hash = '';
    const best = new Map();
    const anchors = doc.querySelectorAll('a[href]');
    for (const a of anchors) {
      let url;
      try {
        url = new URL(a.getAttribute('href'), doc.baseURI);
      } catch (e) {
        continue;
      }
      if (url.protocol !== 'https:' && url.protocol !== 'http:') continue;
      url.hash = '';
      if (url.href === here.href) continue;
      if (/\.(?:pdf|docx?|zip|png|jpe?g)$/i.test(url.pathname)) continue;

      const text = clean(a.textContent || a.getAttribute('aria-label') || a.title);
      if (text.length > 80 || SKIP_TEXT.test(text)) continue;

      let score = 0;
      let type = null;
      if (BILLING_TEXT.test(text)) { score = 6; type = 'billing'; }
      else if (TERMS_TEXT.test(text)) { score = 6; type = 'terms'; }
      else if (PRIVACY_TEXT.test(text)) { score = 5; type = 'privacy'; }
      else if (POLICY_HREF.test(url.pathname)) {
        score = 2;
        type = /privacy/i.test(url.pathname) ? 'privacy' : /refund|cancel|billing/i.test(url.pathname) ? 'billing' : 'terms';
      }
      if (!score) continue;

      // Links in the form or in "By clicking … you agree to …" text are the ones that matter.
      if (a.closest('form')) score += 3;
      else {
        const ctx = a.parentElement && a.parentElement.parentElement;
        const ctxText = ctx ? (ctx.textContent || '').slice(0, 600) : '';
        if (CONSENT_NEAR.test(ctxText)) score += 3;
      }
      if (a.closest('footer, nav, [role="contentinfo"], [role="navigation"]')) score -= 1;

      const label = text.length >= 3 && text.length <= 48 ? text : DEFAULT_LABEL[type];
      const prev = best.get(url.href);
      if (!prev || prev.score < score) best.set(url.href, { url: url.href, label, type, score });
    }

    const sorted = [...best.values()].sort((a, b) => b.score - a.score);
    // Prefer one document of each type first, then fill up with the next best.
    const picked = [];
    const types = new Set();
    for (const l of sorted) {
      if (picked.length >= max) break;
      if (!types.has(l.type)) { picked.push(l); types.add(l.type); }
    }
    for (const l of sorted) {
      if (picked.length >= max) break;
      if (!picked.includes(l)) picked.push(l);
    }
    return picked;
  }

  // ───────────────────────── Pre-ticked boxes ─────────────────────────

  const PRECHECK_BAD =
    /newsletter|marketing|promotion|special offers|\boffers\b|\bdeals\b|partners|third[- ]part|share my|sharing|personali[sz]ed (?:ads|advertising|offers)|advertis|auto-?renew|automatic(?:ally)? renew|subscribe|subscription|text messages|\bsms\b|protection plan|insurance|warranty|donat|round up|\btip\b|add-on|upgrade|premium|membership|trial|news and updates|product updates|email me|send me/i;
  const PRECHECK_OK =
    /remember me|keep me (?:signed|logged) in|stay (?:signed|logged) in|save (?:this|my) (?:card|address|info|details|payment)|same as (?:shipping|billing)|billing address|shipping address|use this address|default/i;

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    if (typeof el.checkVisibility === 'function') return el.checkVisibility({ visibilityProperty: true, opacityProperty: false });
    return el.getClientRects().length > 0;
  }

  function labelFor(box) {
    let label = box.labels && box.labels[0];
    if (!label) label = box.closest('label');
    if (label) return { text: clean(label.innerText || label.textContent), el: label };
    const aria = box.getAttribute('aria-label');
    if (aria) return { text: clean(aria), el: box };
    const ids = box.getAttribute('aria-labelledby');
    if (ids) {
      const ref = ids.split(/\s+/).map((id) => box.ownerDocument.getElementById(id)).find(Boolean);
      if (ref) return { text: clean(ref.textContent), el: ref };
    }
    const parent = box.parentElement;
    const text = parent ? clean(parent.innerText || parent.textContent) : '';
    return { text: text.length <= 240 ? text : '', el: parent || box };
  }

  /** @returns {Array<{label:string, el:Element}>} */
  function findPrecheckedBoxes(doc) {
    const out = [];
    const boxes = doc.querySelectorAll(
      'input[type="checkbox"], [role="checkbox"][aria-checked="true"], [role="switch"][aria-checked="true"]'
    );
    for (const box of boxes) {
      const checked = box.tagName === 'INPUT' ? box.checked : true;
      if (!checked) continue;
      const { text, el } = labelFor(box);
      if (!text || text.length > 300) continue;
      if (!isVisible(box) && !isVisible(el)) continue;
      if (!PRECHECK_BAD.test(text) || PRECHECK_OK.test(text)) continue;
      out.push({ label: text, el: box });
      if (out.length >= 5) break;
    }
    return out;
  }

  Object.assign(TCRF, { detectPage, findPolicyLinks, findPrecheckedBoxes });
})(globalThis);
