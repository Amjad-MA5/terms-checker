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
      every sentence is checked two ways:
        1. patterns   rules.js, exact legal wording, with negation ("we do NOT sell…")
        2. meaning    background.js + vectors.js, an on-device embedding model compares
                      each sentence with example clauses (examples.js)
                     ▼
      banner.js shows one banner (closed Shadow DOM, so the site can't restyle or read it)
```

### Two kinds of matching

| | Patterns | Meaning (vectors) |
|---|---|---|
| How | Regular expressions for known legal wording | Each sentence becomes a 256-number vector and is compared with example clauses for every red flag |
| Strength | Precise and predictable | Catches unusual wording: *"Your plan keeps billing each cycle until you end it"* |
| Weakness | Misses paraphrases | Knows the topic better than who-does-what, so it's kept on a short leash |
| In the banner | Confirmed findings | Adds quotes to confirmed findings; on its own it's shown as a **possible** issue (dashed chip with "?"), never counted in the headline or badge |

The meaning model is [potion-base-8M](https://huggingface.co/minishlab/potion-base-8M) (MIT), a static embedding model distilled from a sentence transformer. It's quantised to 7.3 MB and runs inside the extension's background worker. There's no network access and no neural-network runtime, just look-ups and averages, so a long policy takes milliseconds. To keep it reliable:
- a sentence must be closer to a red-flag example than to any of ~60 **neutral** everyday sentences
- a broad **topic gate** per rule must match the quoted clause itself
- negations and look-alikes are filtered: consumer rights, the user's own powers, reminder emails
- each sentence gets at most one meaning-based label

Thresholds were calibrated on held-out sentences and checked against real policies from Dropbox, Netflix, Signal, Spotify and DuckDuckGo. On the held-out set it finds about 70% of paraphrases the patterns miss, with no false alarms. The tests in `tests/semantic.test.mjs` lock this in, including regressions for every false positive found in real policies. You can turn it off in Settings → Smart matching.

| File | What it does |
|---|---|
| `src/content/rules.js` | **The rule book.** Every red flag: severity, chip label, plain-English explanation, tip, regex patterns and negations. |
| `src/content/examples.js` | Example sentences per red flag for meaning-based matching, the "neutral" everyday sentences, and per-rule topic gates. |
| `src/shared/vectors.js` | On-device vector matching: WordPiece tokenizer, static embeddings, nearest-example search. |
| `src/model/` | The bundled embedding model (7.3 MB, MIT, see `NOTICE.md`). |
| `src/content/analyzer.js` | Text normalisation, sentence splitting, rule matching, merging results, HTML→text. Pure functions, unit-tested in Node. |
| `src/content/page-detect.js` | Signup/checkout detection (URL, buttons, password and card fields, "By clicking… you agree" text), policy-link discovery, pre-ticked boxes. |
| `src/content/banner.js` | The banner UI, "Show me", minimise pill. |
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
4. For meaning-based matching, add a few varied example sentences to [`src/content/examples.js`](src/content/examples.js), and cases to [`tests/semantic.test.mjs`](tests/semantic.test.mjs).
5. Bump `TCRF.RULES_VERSION` so users' cached results are refreshed.

**Rebuilding the model** (only needed to change models): download `model.safetensors` and `tokenizer.json` from the model page into a folder, then run `node scripts/build-model.mjs <folder>`.

---

## Testing

| Command | What it checks |
|---|---|
| `npm test` | 115 unit tests: the rules, the analyzer, the tokenizer and model, held-out recall and false-alarm checks, and real-world regressions (Node 18+, no dependencies) |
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
- **Automated reading has limits.** Patterns can miss unusual wording, and the meaning model can misread a sentence (that's why its finds are labelled "possible"). Every finding shows its source sentence so people can judge for themselves.
- Terms pages that only render with JavaScript can't be read in the background. They're listed as "couldn't read" with a link.
- Payment forms inside third-party iframes (for example, embedded card fields) aren't scanned. Their surrounding page and linked terms are.
- **Not legal advice.**

## License

[MIT](LICENSE). Free to use, modify and share.
