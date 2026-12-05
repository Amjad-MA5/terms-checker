# Privacy Policy: Terms & Conditions Red-Flagger

_Last updated: 5 December 2026_

Terms & Conditions Red-Flagger ("the extension") is a free, open-source browser extension that highlights risky clauses in the fine print of signup and checkout pages. It was built so that it doesn't need your data.

## The short version

- **No data leaves your device.** Everything is analysed locally, inside your browser.
- **No accounts, no analytics, no tracking, no ads.**
- **We don't run any servers.** There is nowhere for your data to go.
- **We never sell or share data.** We don't have any to sell.

## What the extension reads

To do its job, the extension reads the text of the web pages you visit, **on your device only**:

1. **The current page.** On every website, it does a quick local check to see whether the page looks like a signup or checkout page. Only if it does, or if you click **Scan this page**, does it read the page's visible text and form labels to look for risky clauses. This text is not stored and is not sent anywhere.
2. **Linked policy documents.** If that page links to its Terms, Privacy Policy, or Billing/Refund policy, the extension downloads those documents **directly from that website** so it can read them too. These requests:
   - go only to the address the website itself linked to,
   - are sent **without your cookies or login**, and without a referrer,
   - are never sent to private or local-network addresses (unless you're already on one),
   - can be switched off in Settings (**Read linked Terms & Privacy pages**).

## What is stored, and where

Stored in your browser's own extension storage:

| What | Why | How long |
|---|---|---|
| Your settings (on/off switches, banner position, paused sites) | To remember your choices | Until you change them or uninstall. If you've turned on browser sync, your browser may sync these settings between your own devices. |
| Results for linked policy documents (rule IDs and short quoted sentences, keyed by the document's web address) | So the same Terms page isn't downloaded again on every visit | 3 days, then deleted automatically |
| For each site where a banner was shown: the site name, which red flags were found, and when | So the banner starts minimised if you've already seen the same flags on that site recently | Up to 30 days; at most 300 sites |

You can delete all saved results at any time with **Settings → Clear saved results**, and uninstalling the extension removes everything.

## What we don't do

- We don't collect personal information, browsing history, form contents, passwords, or payment details.
- We don't read what you type into forms. The only form details we look at are checkbox labels, to spot pre-ticked options.
- We don't use remote code. All code ships inside the extension package.
- Meaning-based matching uses a small language model that is **bundled with the extension and runs on your device**. Nothing is sent to any AI service.
- We don't transfer data to third parties, and we don't use data for advertising, credit-worthiness, lending, or any purpose unrelated to the extension's single purpose.

## Permissions explained

- **Read and change data on websites** (`http://*/*`, `https://*/*`): needed to recognise signup and checkout pages on any site, show the banner, and download the Terms/Privacy pages those sites link to.
- **Storage**: saves your settings and the short-lived cache described above.
- **Scripting**: lets **Scan this page** work on tabs that were already open when you installed the extension.

## Not legal advice

The extension gives automated, plain-English summaries. It can miss things or be wrong, and it is not legal advice.

## Changes

If this policy changes, the new version will be published at the same address with a new "Last updated" date.

## Contact

Red-Flagger is made and maintained by Muhammed Amjad Abdushakkoor ([GitHub](https://github.com/Amjad-MA5), [LinkedIn](https://www.linkedin.com/in/muhammed-amjad-ma5/)).

Questions or concerns: open an issue on the project's GitHub page: https://github.com/Amjad-MA5/terms-checker/issues
