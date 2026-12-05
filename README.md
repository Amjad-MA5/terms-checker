<p align="center"><img src="src/icons/icon-128.png" width="96" height="96" alt="Red-Flagger logo: a red flag on a dark tile" /></p>

# Terms & Conditions Red-Flagger

**Reads the fine print so you don't have to.** When you're about to sign up for something or pay, Red-Flagger tells you, in plain English, what you'd be agreeing to: automatic renewals, hidden fees, giving up your right to go to court, selling your data, and more.

Free · Private (everything runs on your device) · Open source (MIT) · Chrome, Edge, Brave, Opera, Vivaldi, Firefox and Firefox for Android

![The banner on a signup page](store/screenshots/1-signup-banner.png)

**For everyone:** [What it does](#what-it-does) · [What it looks for](#what-it-looks-for) · [Using it](#using-it) · [Settings](#settings) · [Privacy](#privacy) · [Install](#install)

**For developers:** [How it works](#how-it-works) · [Project files](#project-files) · [Changing the rules](#changing-the-rules) · [Testing](#testing) · [Building from source](#building-from-source) · [Publishing](#publishing) · [Limitations](#limitations)

---

## What it does

1. **You open a signup or checkout page.** For example, a "Start your free trial" page.
2. **Red-Flagger reads it for you.** It reads the page and the Terms, Privacy and Billing pages it links to. This all happens on your computer.
3. **A banner shows what matters.** If it finds anything worth knowing, a banner appears at the top of the page with a short list. Nothing worth knowing? It stays out of your way.

Click any item to see what it means, what you can do about it, and the exact sentence from the terms, highlighted.

![Details, grouped by how serious they are](store/screenshots/2-signup-details.png)

---

## What it looks for

The details are grouped the same way the banner shows them.

### Red flags: the most serious

| In the banner | What it means for you |
|---|---|
| Auto-renews | You'll keep being charged every month or year until you cancel. |
| Trial turns paid | Your free trial becomes a paid plan unless you cancel in time. |
| Hard to cancel | Cancelling may cost a fee, need a phone call, or tie you to a minimum term. |
| No court (arbitration) | Disputes go to a private arbitrator instead of a judge. These are hard to appeal and tend to favour the company. |
| No group lawsuits | You can't team up with other customers in a class action. |
| May sell your data | They may sell your personal information. |

### Worth checking

| In the banner | What it means for you |
|---|---|
| Cancel-by deadline | You must cancel before a set date, or you're charged. |
| No refunds | You may not get your money back. |
| Price can go up | They can raise the price later. |
| Extra fees | Service, processing or restocking fees on top of the price. |
| No jury trial | If it does go to court, a judge decides, not a jury. |
| Short time to complain | You only have a short window to bring a claim. |
| Can use your content | They get broad rights to the photos and posts you upload. |
| Shares data for ads | Your data is shared for targeted advertising. |
| Trains AI on your data | Your data may be used to train AI. |
| Collects sensitive data | Such as your precise location or biometrics. |
| Marketing messages | Signing up also signs you up for marketing texts or emails. |
| Pre-ticked box | A box (like a paid add-on or a marketing opt-in) is already ticked for you. |

### Common fine print: good to know

Standard clauses that are common but still worth knowing: *you cover their legal costs*, *caps what they owe you*, *terms can change*, *can close your account*, *credits can expire*, *keeps your data after you leave*. These never trigger the banner on their own.

### Good signs

It also points out terms in your favour: *doesn't sell your data*, *arbitration opt-out*, *cancel anytime*, *refund guarantee*, *no AI training*.

### Possible issues

Sometimes a sentence means the same thing as a red flag but is worded unusually. A small language model built into the extension catches these. They're shown with a dashed outline and a **?** so you can read the sentence and decide for yourself. They're never counted in the headline or the toolbar number.

---

## Using it

**The banner**
- The headline says how many red flags it found, for example *"6 red flags before you sign up"*.
- Below it are short tags for the most serious items. Click a tag to jump straight to it.
- **See details** opens the full list, grouped as above. Press **Esc** to close it again.

**Each item in the details** opens to show:
- a plain-English explanation
- **What you can do**: a practical tip, such as *"Put a reminder in your calendar a few days before it renews"*
- the exact sentence it found, with the key words highlighted
- **Show me**, which scrolls the page to that sentence and outlines it. For sentences from a linked document, the link opens that document at the sentence.

**Keeping it out of the way**
- **Minimise (–)** shrinks the banner to a small button in the corner showing the count. Click it to bring the banner back. If you return to a site within 30 days and the red flags haven't changed, the banner starts minimised.
- **Close (×)** hides it for now.
- **Don't check this site**, at the bottom of the details, switches it off for that site.

**The toolbar button**
- The icon shows how many red flags it found on the page (or how many things are worth checking, if there are no red flags), or a tick if it checked and found nothing serious.
- Click it to see a summary, to **Scan this page** (this works on any page, including a Terms of Service page you're reading), to turn automatic checking on or off, or to pause the current site.

---

## Settings

Open them from the toolbar button or your browser's extensions page.

| Setting | What it does | Default |
|---|---|---|
| Check pages automatically | Checks signup and checkout pages as they load. When off, nothing runs until you click *Scan this page*. | On |
| Read linked Terms & Privacy pages | Also reads the policies the page links to. Most traps hide there. They're downloaded without your cookies. | On |
| Smart matching | Uses the on-device language model to catch unusual wording, marked as *possible*. | On |
| Include common clauses | Shows the *Common fine print* group in the details. | On |
| Banner position | Top or bottom of the page. | Top |
| Paused sites | Sites you've switched off. Turn them back on here. | None |
| Clear saved results | Deletes everything Red-Flagger has stored. | |

---

## Privacy

- **Nothing leaves your device.** All reading and matching happens in your browser.
- **No accounts, analytics, tracking or ads.** There are no servers.
- **Linked policies are downloaded straight from the website,** without your cookies, login or referrer. Private and local-network addresses are blocked.
- **It never reads what you type into forms.** The only form details it looks at are checkbox labels, to spot pre-ticked boxes.

**What it stores, in your browser only:**
- your settings, until you change them
- results for linked policy pages, deleted after **3 days**
- the sites where a banner was shown, deleted after **30 days** (at most 300 sites)

The full policy is in [PRIVACY.md](PRIVACY.md).

---

## Install

Store listings are on the way. Until then, you can install it from this repository in a couple of minutes.

**Get the code:** click **Code → Download ZIP** on GitHub and unzip it, or run `git clone`.

### Chrome, Edge, Brave, Opera or Vivaldi

Needs Chrome 110 or newer (or a browser built on the same version).

1. Go to `chrome://extensions` (in Edge, `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose the **`src`** folder.

No build step is needed.

### Firefox

Needs Firefox 140 or newer, and [Node.js](https://nodejs.org) 18 or newer.

1. In the project folder, run `npm run build`. This creates `dist/firefox`.
2. Go to `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and choose `dist/firefox/manifest.json`.

Firefox removes temporary add-ons when it restarts. After changing the code, run `npm run build` again and click **Reload** on that page.

### Firefox for Android

Needs Firefox for Android 142 or newer. Once the add-on is on addons.mozilla.org, install it from there on your phone. To test a local build on a phone or emulator:

1. In Firefox for Android, turn on **Settings → Remote debugging via USB**, and connect the device with `adb` (`adb devices` lists its id).
2. Run `npm run build`, then `npx web-ext run -t firefox-android --source-dir dist/firefox --adb-device <device id>`. (`web-ext` is a dev dependency, so run `npm install` once first.)
3. For the demo pages, run `npm run demo` and `adb reverse tcp:8787 tcp:8787`, then open `http://localhost:8787/signup.html` in Firefox on the device. web-ext's `--start-url` doesn't work on Android. Use `localhost` rather than the emulator's `10.0.2.2` address: on `10.0.2.2` the linked Terms and Privacy pages show as *couldn't read*.

On Android the toolbar button lives in Firefox's **⋮ menu → Extensions → Red-Flagger**, and the banner works the same as on desktop.

### Try it on the demo pages

```bash
npm run demo        # serves fictional demo sites at http://localhost:8787
```

| Page | What you'll see |
|---|---|
| `signup.html` | A streaming signup with lots of red flags, including some in its linked Terms and Privacy pages |
| `checkout.html` | A checkout with a pre-ticked add-on, extra fees and arbitration |
| `clean-signup.html`, `login.html` | No banner: nothing to flag, and a login isn't a signup |
| `terms.html`, `privacy.html`, `sale-terms.html` | Plain policy pages. Use **Scan this page** from the toolbar. |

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
        1. patterns   rules.js: exact legal wording, with negations ("we do NOT sell…")
        2. meaning    background.js + vectors.js: an on-device model compares each
                      sentence with example clauses (examples.js)
                     ▼
      banner.js shows one banner (closed Shadow DOM, so the site can't restyle or read it)
```

**Detection is deliberately cautious.** It needs a clear signal that you're signing up or paying, such as a "Create account" or "Place order" button, a new-password field or card fields, plus supporting evidence. Login pages, newsletter boxes and footers don't count. The banner appears automatically only for *Red flags* or *Worth checking* items, never for common fine print alone. Anyone can scan any page by hand from the toolbar.

### Two kinds of matching

| | Patterns | Meaning |
|---|---|---|
| How | Regular expressions for known legal wording | Each sentence becomes a list of 256 numbers (a vector) and is compared with example clauses for every red flag |
| Good at | Precise and predictable | Unusual wording, like *"Your plan keeps billing each cycle until you end it"* |
| Weak at | Rephrased clauses | Knows the topic better than who does what to whom, so it's tightly limited |
| In the banner | Confirmed findings | Adds quotes to confirmed findings. On its own, it shows up under **Possible issues**, never in the headline or toolbar count. |

The meaning model is [potion-base-8M](https://huggingface.co/minishlab/potion-base-8M) (MIT), a small static embedding model. It's compressed to 7.3 MB and runs in the extension's background worker. There's no network access and no neural-network runtime, just look-ups and averages, so even a long policy takes milliseconds. To keep it reliable:
- a sentence must be closer to a red-flag example than to any of about 60 **neutral** everyday sentences
- a broad **topic check** for each rule must match the quoted clause itself
- negations and look-alikes are filtered out: consumer rights, things *you* can do, reminder emails
- each sentence gets at most one meaning-based label

Thresholds were tuned on held-out sentences and checked against real policies from Dropbox, Netflix, Signal, Spotify and DuckDuckGo. On the held-out set it finds about 70% of the rephrased clauses the patterns miss, with no false alarms. [`tests/semantic.test.mjs`](tests/semantic.test.mjs) locks this in, including a regression test for every false alarm found in a real policy.

---

## Project files

| File | What it does |
|---|---|
| [`src/content/rules.js`](src/content/rules.js) | **The rule book.** Every red flag: severity, tag label, plain-English explanation, tip, regex patterns and negations. |
| [`src/content/examples.js`](src/content/examples.js) | Example sentences for each red flag (for meaning-based matching), the neutral everyday sentences, and each rule's topic check. |
| [`src/shared/vectors.js`](src/shared/vectors.js) | On-device meaning matching: tokenizer, embeddings, nearest-example search. |
| [`src/model/`](src/model/) | The bundled language model (7.3 MB, MIT, see [`NOTICE.md`](src/model/NOTICE.md)). |
| [`src/content/analyzer.js`](src/content/analyzer.js) | Cleans up text, splits sentences, runs the rules and merges results. Pure functions, unit-tested in Node. |
| [`src/content/page-detect.js`](src/content/page-detect.js) | Spots signup and checkout pages, finds policy links and pre-ticked boxes. |
| [`src/content/banner.js`](src/content/banner.js) | The banner: headline, tags, the details panel grouped by severity, line icons, *Show me*, and the minimised button. |
| [`src/content/content.js`](src/content/content.js) | Decides when to scan, follows single-page-app navigation, caches results, updates the toolbar count, answers the popup. |
| [`src/background.js`](src/background.js) | Downloads linked policies, runs the meaning model, sets the toolbar count, cleans up old stored data, opens the welcome page on install. |
| [`src/popup/`](src/popup/), [`src/options/`](src/options/) | The toolbar popup, and the settings/welcome page (with a live demo of the banner). |
| [`store/`](store/) | Store text and screenshots. |

---

## Changing the rules

Rules live in [`src/content/rules.js`](src/content/rules.js). To add or change one:

1. Edit or add a rule (`id`, `severity`, `icon`, `chip`, `title`, `explain`, `tip`, `hint`, `patterns`, `negations`). The severity decides the group: `high` is a *Red flag*, `medium` is *Worth checking*, `low` is *Common fine print*, and `kind: 'good'` is a *Good sign*.
2. **Give it an icon in the banner.** The banner uses its own line icons, listed by rule `id` in `RULE_ICONS` in [`src/content/banner.js`](src/content/banner.js) (24×24 SVG paths, 2px stroke). A rule without one gets a plain document icon. The emoji `icon` field in `rules.js` is only used by the popup and the settings page.
3. Add test sentences to [`tests/analyzer.test.mjs`](tests/analyzer.test.mjs): one in `SHOULD_FLAG`, and any look-alikes in `SHOULD_NOT_FLAG`.
4. For meaning-based matching, add a few varied example sentences to [`src/content/examples.js`](src/content/examples.js), and test cases to [`tests/semantic.test.mjs`](tests/semantic.test.mjs).
5. Run `npm test`.
6. Bump `TCRF.RULES_VERSION` so people's saved results are refreshed.

**Rebuilding the model** (only needed to switch models): download `model.safetensors` and `tokenizer.json` from the model page into a folder, then run `node scripts/build-model.mjs <folder>`.

---

## Testing

Everything runs on Node 18+ with no dependencies to install.

| Command | What it checks |
|---|---|
| `npm test` | 115 unit tests: the rules, the analyzer, the tokenizer and model, held-out accuracy and false-alarm checks, and real-world regressions |
| `npm run e2e` | Loads the real extension into headless Chrome and visits the demo pages: the banner appears (or stays quiet), the details list the right findings with tips, quotes and sources, *Show me* highlights the sentence, minimise works, and the popup and settings pages load |
| `npm run e2e:firefox` | Builds, then runs the Firefox package in headless Firefox: the banner appears, the details panel opens with grouped findings, login pages stay quiet, and meaning-based matching works. Screenshots go to `dist/firefox-screenshots/`. |
| `npm run screenshots` | Same as `e2e`, and also saves the store screenshots to `store/screenshots/` |
| `npm run lint:firefox` | Mozilla's `web-ext lint`, the same check addons.mozilla.org runs on upload (downloads `web-ext` with npx) |

---

## Building from source

The JavaScript, HTML and CSS are hand-written and shipped exactly as they are in `src/`. There's no bundler, minifier or transpiler. A few packaged files are generated by scripts in this repository:

| Packaged file | Made from | Made by |
|---|---|---|
| `model/vectors.bin`, `model/vocab.txt` | `model.safetensors` and `tokenizer.json` from [potion-base-8M](https://huggingface.co/minishlab/potion-base-8M) | [`scripts/build-model.mjs`](scripts/build-model.mjs): compresses the model's numbers to 8-bit and saves its word list as plain text |
| `manifest.json` (Firefox package) | `src/manifest.json` | [`scripts/build.mjs`](scripts/build.mjs): adds the Firefox add-on ID and settings |
| `icons/*.png` | `assets/icon.svg` | [`scripts/make-icons.mjs`](scripts/make-icons.mjs) (needs Chrome) |

To rebuild the Firefox package from source you need [Node.js](https://nodejs.org) 18 or newer. Nothing needs installing with npm.

1. Download the two original model files into a new folder, pinned to the exact version used:
   ```bash
   mkdir model-download
   curl -L -o model-download/model.safetensors https://huggingface.co/minishlab/potion-base-8M/resolve/bf8b056651a2c21b8d2565580b8569da283cab23/model.safetensors
   curl -L -o model-download/tokenizer.json https://huggingface.co/minishlab/potion-base-8M/resolve/bf8b056651a2c21b8d2565580b8569da283cab23/tokenizer.json
   ```
2. Regenerate the model files. This overwrites `src/model/vectors.bin` and `src/model/vocab.txt`:
   ```bash
   node scripts/build-model.mjs model-download
   ```
3. Build the packages: `npm run build`. The Firefox package is `dist/firefox/` and `dist/red-flagger-firefox-<version>.zip`.

The regenerated model files are byte-for-byte identical to the ones shipped. Their SHA-256 checksums:

```
a0bb4e78f22e5cf5c4df5209cc6d2fd17b44b9b00a19b1b7ea12a64aef6472e6  src/model/vectors.bin
7039169b5d11e3b0a132984a485013b5d4a686d3179e78a992066b16bf9caa23  src/model/vocab.txt
```

Check them with `sha256sum src/model/*` on Linux or Git Bash, or `shasum -a 256 src/model/*` on macOS.

---

## Publishing

1. Bump `version` in `src/manifest.json` and `package.json`.
2. Run `npm test && npm run build`. This creates:
   - `dist/red-flagger-chrome-<version>.zip` for Chrome, Edge, Opera and Brave
   - `dist/red-flagger-firefox-<version>.zip` for Firefox
   - `dist/red-flagger-source-<version>.zip`, the source code Firefox asks for (see [Building from source](#building-from-source))

   If the build says a zip is *in use* (OneDrive or an open browser tab can lock it), it writes a `-rebuilt.zip` next to it. Upload that one.
3. Make the repository public so [`PRIVACY.md`](PRIVACY.md) has a web address (its Contact section already points to this repo's issues page).
4. Submit, using the copy-and-paste text in [`store/LISTING.md`](store/LISTING.md):
   - **Chrome Web Store:** <https://chrome.google.com/webstore/devconsole>. One-time developer fee. Upload the Chrome zip. Extensions that run on all sites usually take a few days to review.
   - **Microsoft Edge Add-ons:** <https://partner.microsoft.com/dashboard/microsoftedge>. Free. Upload the same Chrome zip.
   - **Firefox Add-ons:** <https://addons.mozilla.org/developers/>. Free. Upload the Firefox zip. When asked whether you need to submit source code, answer **Yes** and upload the source zip: the language model files are generated by a script, which Firefox's rules count as a build tool. Choose the **MIT License**. Firefox shows the privacy policy itself, so paste the plain-text version from `LISTING.md` instead of a link.
5. Set the price to **Free** and visibility to **Public** in each dashboard.

[`store/LISTING.md`](store/LISTING.md) has everything the store forms ask for: name, short summaries (132 characters for Chrome, 250 for Firefox), the full description, categories, screenshots and sizes, permission explanations, the Firefox privacy policy text, and notes for reviewers.

---

## Limitations

- **English only** for now. The rules match English wording.
- **Automated reading has limits.** Patterns can miss unusual wording, and the meaning model can misread a sentence (that's why its finds are labelled *possible*). Every finding shows the sentence it came from, so you can judge for yourself.
- Terms pages that only appear after JavaScript runs can't be read in the background. They're listed as *couldn't read*, with a link to open them yourself.
- Payment forms inside embedded third-party frames (such as some card fields) aren't scanned. The page around them and its linked terms still are.
- **It's not legal advice.**

## License

[MIT](LICENSE). Free to use, change and share. The bundled language model is also MIT; see [`src/model/NOTICE.md`](src/model/NOTICE.md).

---

<sub>Made by Muhammed Amjad Abdushakkoor · [LinkedIn](https://www.linkedin.com/in/muhammed-amjad-ma5/) · [GitHub](https://github.com/Amjad-MA5)</sub>
