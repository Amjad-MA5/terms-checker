# Store listing: copy & paste

Everything the Chrome Web Store, Microsoft Edge Add-ons and Firefox Add-ons (AMO) dashboards ask for.

---

## Name

Terms & Conditions Red-Flagger

## Short description / summary

(Chrome ≤ 132 characters; it's also the manifest `description`.)

> Spots auto-renewals, forced arbitration, data selling and other fine-print traps on signup and checkout pages.

**Firefox AMO summary** (up to 250 characters, so it can say a little more):

> Spots auto-renewals, free trials that turn paid, forced arbitration, data selling and other fine-print traps on signup and checkout pages, and explains each one in plain English. Everything runs on your device.

## Detailed description

(Same text for every store. Plain text, no emoji or HTML, so it renders the same on Chrome, Edge and Firefox.)

```
Nobody reads the Terms & Conditions. Red-Flagger reads them for you.

When you're about to sign up for something or pay, Red-Flagger checks the page's fine print and the Terms, Privacy and Billing policies it links to. A small banner at the top of the page then tells you what you'd be agreeing to, in plain English, before you click "Agree".

HOW IT WORKS
- Open a signup or checkout page. If there's anything worth knowing, a banner appears with the number of red flags and a short tag for each one.
- Click "See details" for everything it found, grouped into Red flags, Worth checking, Possible issues and Good signs.
- Open any item for a plain-English explanation, what you can do about it, and the exact sentence from the terms, highlighted. "Show me" scrolls to that sentence on the page.
- On any other page, such as a Terms of Service page, click the toolbar button and choose "Scan this page".

WHAT IT FLAGS
Your money
- Subscriptions that renew automatically
- Free trials that turn into paid plans
- Plans that are hard to cancel: cancellation fees, minimum terms, "call to cancel"
- Cancel-by deadlines
- No-refund policies
- Prices that can go up later
- Extra service, processing and restocking fees
- Boxes already ticked for you, such as paid add-ons or marketing opt-ins

Your rights
- Forced arbitration: giving up your right to go to court
- Class-action waivers
- Jury-trial waivers
- Short deadlines to bring a claim

Your data
- Selling your personal information
- Sharing your data for targeted advertising
- Using your data to train AI
- Collecting sensitive data such as precise location or biometrics
- Signing you up for marketing texts and emails
- Broad rights to use the photos and posts you upload

It also notes common fine print worth knowing, like terms that can change, capped liability and credits that expire, and points out good signs such as "doesn't sell your data", "cancel anytime" or "you can opt out of arbitration".

UNDERSTANDS MEANING, NOT JUST KEYWORDS
A small language model built into the add-on also catches clauses worded in unusual ways. These are marked as "possible", so you can read the sentence and decide for yourself.

STAYS OUT OF YOUR WAY
- Quiet on every page that isn't a signup or checkout
- Minimise it to a small button in the corner, or switch it off for any site in one click
- Put the banner at the top or bottom of the page

PRIVATE BY DESIGN
- Everything is analysed on your device. No accounts, no tracking, no analytics, no servers.
- Linked policy pages are downloaded straight from the website, without your cookies or login.
- Free and open source (MIT licence).

Red-Flagger gives automated summaries and isn't legal advice. It can miss things, but it's a lot better than not reading the fine print at all.

Made by Muhammed Amjad Abdushakkoor. Source code: https://github.com/Amjad-MA5/terms-checker
```

## Developer details

| Field | Value |
|---|---|
| Publisher / developer name | Muhammed Amjad Abdushakkoor |
| Website / homepage URL | https://github.com/Amjad-MA5/terms-checker (also the manifest's `homepage_url`) |
| Support URL | https://github.com/Amjad-MA5/terms-checker/issues |

Use the publisher name above in the Chrome Web Store and Edge developer accounts so the listing, the Firefox "Author" line (set by `scripts/build.mjs` from `package.json`) and the extension's own footer all match.

## Category

- **Chrome Web Store:** Make Chrome Yours → *Privacy & Security* (alternative: Lifestyle → *Shopping*)
- **Edge Add-ons:** *Productivity* or *Shopping*
- **Firefox AMO:** *Privacy & Security*, *Shopping*

## Language

English (the rules match English-language terms).

## Images

| Asset | File | Size |
|---|---|---|
| Store icon | `src/icons/icon-128.png` | 128×128 |
| Screenshot 1: banner on a signup page | `store/screenshots/1-signup-banner.png` | 1280×800 |
| Screenshot 2: plain-English details | `store/screenshots/2-signup-details.png` | 1280×800 |
| Screenshot 3: checkout page | `store/screenshots/3-checkout-details.png` | 1280×800 |
| Screenshot 4: welcome page with live demo | `store/screenshots/4-welcome.png` | 1280×800 |
| Screenshot 5: settings | `store/screenshots/6-settings.png` | 1280×800 |
| (spare) welcome demo, details open | `store/screenshots/5-welcome-demo-open.png` | 1280×800 |
| Small promo tile | `store/screenshots/promo-tile-440x280.png` | 440×280 |

The screenshots use fictional demo sites from `tests/demo/`. Regenerate them with `npm run screenshots`.

---

## Privacy & permissions (Chrome "Privacy practices" tab)

**Single purpose:**
> Shows a plain-English summary of risky clauses (such as auto-renewal, forced arbitration and data selling) found in the terms and fine print of signup and checkout pages.

**Permission justifications:**

| Permission | Justification |
|---|---|
| `storage` | Saves the user's settings (on/off, banner position, paused sites) and a 3-day local cache of analysed policy pages so they aren't downloaded repeatedly. |
| `scripting` | Lets the user click "Scan this page" on tabs that were already open before the extension was installed, by injecting the extension's own bundled scripts. |
| Host permissions `http://*/*`, `https://*/*` | Signup and checkout pages can be on any website. The extension needs to (1) recognise those pages and show its banner, and (2) download the Terms/Privacy/Billing pages they link to, so it can read the fine print. All processing is local, and requests are made without cookies. |

**Remote code:** No, I am not using remote code. All JavaScript is included in the package. (The package also contains a small on-device language model, `model/vectors.bin`. It's a data file read by our own bundled code, not executable code, and nothing is downloaded at runtime.)

**Data usage:** The extension does not collect or transmit any user data. Page text is processed locally and never leaves the device. If the form insists on a category, tick **Website content** and note: *"Processed locally on the user's device only to detect risky clauses; never transmitted, stored on a server or shared."* Then certify all three statements:
- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** `https://github.com/Amjad-MA5/terms-checker/blob/main/PRIVACY.md` (the repository must be public).

## Firefox AMO specifics

- Upload `dist/red-flagger-firefox-<version>.zip`.
- "Do you need to submit source code?" **Yes.** Upload `dist/red-flagger-source-<version>.zip` (made by `npm run build`). The JavaScript isn't minified or bundled, but `model/vectors.bin` and `model/vocab.txt` are generated by `scripts/build-model.mjs`, which AMO's rules count as "a custom tool that generates files". Build steps are in the README under "Building from source", and in the reviewer notes below.
- Data collection is declared in the manifest as `"none"`, so AMO's consent screen shows no data collection.
- **Firefox for Android:** the built manifest includes `browser_specific_settings.gecko_android` (minimum version 142), so AMO marks the add-on as Android-compatible automatically and locks that setting. Leave it on. Under Categories, also pick the Android categories (*Privacy & Security*, *Shopping*).
- **Bundled binary file:** `model/vectors.bin` is data, not code. It holds the int8-quantised word vectors of the MIT-licensed [potion-base-8M](https://huggingface.co/minishlab/potion-base-8M) embedding model, converted by `scripts/build-model.mjs`. Origin and license are in `model/NOTICE.md`. All code that reads it is plain JavaScript in `shared/vectors.js`.
- The add-on ID is fixed in `scripts/build.mjs` (`GECKO_ID`). Never change it after your first upload.
- **License:** MIT License (matches `LICENSE` and `package.json`).

### Privacy policy field (AMO hosts the text itself, so paste it rather than a link)

Plain text, kept in step with `PRIVACY.md`.

```
Terms & Conditions Red-Flagger: Privacy Policy
Last updated: 5 December 2026

In short: Red-Flagger does not collect, send or sell any data. Everything is analysed inside your browser. There are no accounts, no analytics, no tracking and no ads, and the developer runs no servers.

WHAT THE ADD-ON READS
- The current page. On each website it checks, on your device, whether the page looks like a signup or checkout page. Only then, or when you click "Scan this page", does it read the page's visible text and checkbox labels. It never reads what you type into forms.
- Linked policy pages. If the page links to its Terms, Privacy Policy or Billing/Refund policy, the add-on downloads those pages directly from that website so it can read them too. These requests go only to the address the website linked to, are sent without your cookies, login or referrer, never go to private or local-network addresses, and can be switched off in Settings ("Read linked Terms & Privacy pages").

WHAT IS STORED (in your browser's add-on storage only)
- Your settings (switches, banner position, paused sites). Kept until you change them or uninstall. If you use Firefox Sync, Firefox may sync these settings between your own devices.
- Results for linked policy pages (which red flags were found, with short quoted sentences, keyed by the page's address), so the same page isn't downloaded again on every visit. Deleted after 3 days.
- For each site where a banner was shown: the site name, which red flags were found, and when, so the banner starts minimised if you've already seen the same flags there. Deleted after 30 days; at most 300 sites.
You can delete saved results at any time in Settings > "Clear saved results". Uninstalling the add-on removes everything.

WHAT IT DOESN'T DO
- It doesn't collect personal information, browsing history, form contents, passwords or payment details.
- It doesn't use remote code. All code ships inside the add-on.
- Meaning-based matching uses a small language model that is bundled with the add-on and runs on your device. Nothing is sent to any AI service.
- It doesn't share data with or sell data to anyone.

NOT LEGAL ADVICE
The add-on gives automated, plain-English summaries. It can miss things or be wrong.

CHANGES
If this policy changes, the updated version will be published here with a new date.

CONTACT
Red-Flagger is made and maintained by Muhammed Amjad Abdushakkoor (https://github.com/Amjad-MA5).
Questions or concerns: open an issue at https://github.com/Amjad-MA5/terms-checker/issues
```

## Notes for reviewers (optional field)

```
To test: open any signup or checkout page (for example a streaming service's "start free trial" page). A banner appears at the top listing risky clauses found in the page and in its linked Terms/Privacy pages. You can also click the toolbar icon → "Scan this page" on any page, including a Terms of Service page. All analysis is local; no network requests are made except fetching the policy pages that the visited site links to (without cookies).

Source code: all JavaScript, HTML and CSS is hand-written and included as-is (no bundler, minifier or transpiler). The only generated files are model/vectors.bin and model/vocab.txt, a compressed copy of the MIT-licensed potion-base-8M embedding model (https://huggingface.co/minishlab/potion-base-8M), and the Firefox manifest.json, which scripts/build.mjs makes from src/manifest.json.

To rebuild (Node.js 18+, no npm install needed; the web-ext devDependency in package.json is only used for linting and device testing, not for building):
1. Download model.safetensors and tokenizer.json, model revision bf8b056651a2c21b8d2565580b8569da283cab23, into a folder named model-download:
   https://huggingface.co/minishlab/potion-base-8M/resolve/bf8b056651a2c21b8d2565580b8569da283cab23/model.safetensors
   https://huggingface.co/minishlab/potion-base-8M/resolve/bf8b056651a2c21b8d2565580b8569da283cab23/tokenizer.json
2. node scripts/build-model.mjs model-download
3. npm run build   (the Firefox package is dist/firefox/)

The regenerated files are byte-identical to the shipped ones. SHA-256:
vectors.bin  a0bb4e78f22e5cf5c4df5209cc6d2fd17b44b9b00a19b1b7ea12a64aef6472e6
vocab.txt    7039169b5d11e3b0a132984a485013b5d4a686d3179e78a992066b16bf9caa23
```
