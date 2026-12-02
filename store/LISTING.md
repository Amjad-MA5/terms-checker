# Store listing: copy & paste

Everything the Chrome Web Store, Microsoft Edge Add-ons and Firefox Add-ons (AMO) dashboards ask for.

---

## Name

Terms & Conditions Red-Flagger

## Short description / summary

(Chrome ≤ 132 characters; it's also the manifest `description`.)

> Spots auto-renewals, forced arbitration, data selling and other fine-print traps on signup and checkout pages.

## Detailed description

```
Nobody reads the Terms & Conditions. Red-Flagger reads them for you.

When you're about to sign up for something or pay, Red-Flagger scans the page's fine print and the Terms, Privacy and Billing policies it links to. It then shows a single, easy-to-read banner with the things you'd actually want to know before clicking "Agree".

WHAT IT FLAGS
🔁 Auto-renewals: you'll keep being charged until you cancel
⏳ Free trials that quietly turn into paid plans
📞 Hard-to-cancel plans: cancellation fees, minimum terms, "call to cancel"
📅 Cancel-by deadlines
🚫 No-refund policies
📈 Prices that can go up later
🧾 Extra service, processing and restocking fees
⚖️ Forced arbitration: giving up your right to go to court
👥 Class-action waivers
🏛️ Jury-trial waivers and short deadlines to bring a claim
💸 Selling your personal information
📢 Sharing your data for targeted advertising
🤖 Using your data to train AI
📍 Collecting sensitive data such as precise location or biometrics
📬 Signing you up for marketing texts and emails
📸 Broad rights to use the photos and posts you upload
☑️ Boxes that are already ticked for you, like add-ons or marketing opt-ins

It also points out good signs, such as "doesn't sell your data", "cancel anytime" or "you can opt out of arbitration".

DESIGNED FOR EVERYONE
• One banner, colour-coded: red means watch out, amber means heads up
• Plain English: what each clause means for you, and what you can do about it
• The exact sentence it found, highlighted, with a "Show me" button that jumps to it on the page
• Minimise it to a small pill, or switch it off for any site with one click
• Understands meaning, not just keywords: a small model on your device also catches clauses worded in unusual ways, clearly marked as "possible"

PRIVATE BY DESIGN
• Everything runs on your device. No accounts, no tracking, no analytics, no servers.
• Linked policy pages are downloaded straight from the website, without your cookies.
• Free and open source.

Red-Flagger gives automated summaries and isn't legal advice, but it's a lot better than not reading the fine print at all.
```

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

**Privacy policy URL:** link to `PRIVACY.md` in your public GitHub repository (for example, `https://github.com/<you>/<repo>/blob/main/PRIVACY.md`). Add your repo URL to the Contact section of `PRIVACY.md` first.

## Firefox AMO specifics

- Upload `dist/red-flagger-firefox-<version>.zip`.
- "Do you need to submit source code?" **No.** The code isn't minified or bundled; what's in the zip is the source.
- Data collection is declared in the manifest as `"none"`, so AMO's consent screen shows no data collection.
- **Bundled binary file:** `model/vectors.bin` is data, not code. It holds the int8-quantised word vectors of the MIT-licensed [potion-base-8M](https://huggingface.co/minishlab/potion-base-8M) embedding model, converted by `scripts/build-model.mjs`. Origin and license are in `model/NOTICE.md`. All code that reads it is plain JavaScript in `shared/vectors.js`.
- The add-on ID is fixed in `scripts/build.mjs` (`GECKO_ID`). Never change it after your first upload.

## Notes for reviewers (optional field)

```
To test: open any signup or checkout page (for example a streaming service's "start free trial" page). A banner appears at the top listing risky clauses found in the page and in its linked Terms/Privacy pages. You can also click the toolbar icon → "Scan this page" on any page, including a Terms of Service page. All analysis is local; no network requests are made except fetching the policy pages that the visited site links to (without cookies).
```
