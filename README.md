# Terms & Conditions Red-Flagger

A free, private browser extension that reads the fine print for you. When you're about to **sign up** or **pay**, it scans the page and the Terms, Privacy and Billing pages it links to, then shows **one banner** with the things worth knowing, in plain English.

![Banner on a signup page](store/screenshots/1-signup-banner.png)

- **Flags** auto-renewals, free trials that turn paid, hard-to-cancel plans, no-refund policies, price rises, hidden fees, forced arbitration, class-action and jury waivers, data selling and ad-sharing, AI training on your data, sensitive-data collection, marketing opt-ins, content licences, and pre-ticked boxes.
- **Explains** each one: what it means, what you can do, and the exact sentence it came from (highlighted, with **Show me** to jump to it on the page).
- **Points out good signs** too: "doesn't sell your data", "cancel anytime", "arbitration opt-out", "money-back guarantee".
- **Private:** everything runs on your device. No servers, accounts, analytics or tracking. Linked policies are fetched from the site itself, without cookies.
- Works in **Chrome, Edge, Brave, Opera, Vivaldi and Firefox** (Manifest V3, no dependencies, no build step for development).

![Details panel](store/screenshots/2-signup-details.png)

---

## Try it locally

### Chrome / Edge / Brave
1. Open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**.
2. Click **Load unpacked** and choose the **`src`** folder.

### Firefox
1. Run `npm run build` (creates `dist/firefox`).
2. Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → pick `dist/firefox/manifest.json`.

### Demo pages
```bash
npm run demo        # serves fictional demo sites at http://localhost:8787
```
Open `http://localhost:8787/signup.html` or `checkout.html` to see the banner. `clean-signup.html` and `login.html` show it staying quiet.

---

## How it works

```
page loads ─▶ page-detect.js ─ is this a signup/checkout page? ─ no ─▶ (do nothing)
                     │ yes
                     ▼
      analyzer.js reads the visible page text  +  pre-ticked boxes
                     │
      finds Terms / Privacy / Billing links ─▶ background.js downloads them
                     │                          (no cookies, private IPs blocked)
                     ▼
      rules.js matched sentence by sentence (with negation: "we do NOT sell…")
                     ▼
      banner.js shows one banner (closed Shadow DOM, so the site can't restyle or read it)
```

| File | What it does |
|---|---|
| `src/content/rules.js` | **The rule book.** Every red flag: severity, chip label, plain-English explanation, tip, regex patterns and negations. |
| `src/content/analyzer.js` | Text normalisation, sentence splitting, rule matching, merging results, HTML→text. Pure functions, unit-tested in Node. |
| `src/content/page-detect.js` | Signup/checkout detection (URL, buttons, password and card fields, "By clicking… you agree" text), policy-link discovery, pre-ticked boxes. |
| `src/content/banner.js` | The banner UI, "Show me", minimise pill, light/dark themes. |
| `src/content/content.js` | Orchestration: when to scan, single-page-app navigation, caching, badge, popup messages. |
| `src/background.js` | Fetches linked policy pages, sets the badge, opens the welcome page on install. |
| `src/popup/`, `src/options/` | Toolbar popup (status, scan any page, pause a site) and the settings/welcome page. |

**Detection is deliberately conservative.** It needs a clear signup/checkout intent (such as a "Create account" or "Place order" button, a new-password field, or card fields) plus supporting evidence. Login pages, newsletter boxes and footers don't trigger it. Automatic banners appear only for "Watch out" or "Heads up" findings, never for common boilerplate alone. Anyone can scan any page by hand from the toolbar.

---

## Tuning the rules

Rules live in [`src/content/rules.js`](src/content/rules.js). To add or change one:

1. Edit or add a rule (`id`, `severity`, `icon`, `chip`, `title`, `explain`, `tip`, `hint`, `patterns`, `negations`).
2. Add example sentences to [`tests/analyzer.test.mjs`](tests/analyzer.test.mjs): one in `SHOULD_FLAG`, and any look-alikes in `SHOULD_NOT_FLAG`.
3. Run `npm test`.
4. Bump `TCRF.RULES_VERSION` so users' cached results are refreshed.

---

## Testing

| Command | What it checks |
|---|---|
| `npm test` | 90+ unit tests of the rules and analyzer (Node 18+, no dependencies) |
| `npm run e2e` | Loads the real extension into headless Chrome, visits the demo pages, checks the banner, details, "Show me", minimise, popup and settings |
| `npm run e2e:firefox` | Builds, then runs the Firefox package in headless Firefox |
| `npm run screenshots` | Same as `e2e`, and saves store screenshots to `store/screenshots/` |
| `npm run lint:firefox` | Mozilla's `web-ext lint`, which AMO runs on upload (downloads `web-ext` via npx) |

---

## Publishing (free for users)

1. Bump `version` in `src/manifest.json` (and `package.json`).
2. Run `npm test && npm run build`. This creates:
   - `dist/red-flagger-chrome-<version>.zip` for Chrome, Edge, Opera and Brave
   - `dist/red-flagger-firefox-<version>.zip` for Firefox
3. Put the repo on GitHub (public) so `PRIVACY.md` has a URL, and add that URL to its Contact section.
4. Submit:
   - **Chrome Web Store:** <https://chrome.google.com/webstore/devconsole>. Needs a one-time developer registration fee. Upload the Chrome zip and paste the text from [`store/LISTING.md`](store/LISTING.md). Extensions with broad host permissions usually get a longer review (often a few days).
   - **Microsoft Edge Add-ons:** <https://partner.microsoft.com/dashboard/microsoftedge>. Free. Same Chrome zip.
   - **Firefox Add-ons (AMO):** <https://addons.mozilla.org/developers/>. Free. Upload the Firefox zip and answer "No" to source-code submission (nothing is minified).
5. Set the price to **Free** and visibility to **Public** in each dashboard.

All store text, permission justifications and image sizes are in [`store/LISTING.md`](store/LISTING.md).

---

## Limitations

- **English only** for now. The rules match English wording.
- **Pattern matching, not AI.** It's fast, private and predictable, but it can miss unusual wording or occasionally flag something harmless. Every finding shows its source sentence so people can judge for themselves.
- Terms pages that only render with JavaScript can't be read in the background. They're listed as "couldn't read" with a link.
- Payment forms inside third-party iframes (for example, embedded card fields) aren't scanned. Their surrounding page and linked terms are.
- **Not legal advice.**

## License

[MIT](LICENSE). Free to use, modify and share.
