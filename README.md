# Batwa Bills

Save your Pakistani utility bill numbers once, on your own device. Next time, check a bill in one click.

**Website:** https://batwa-bills.vercel.app · **Chrome extension:** [download](https://github.com/batwa-app/batwa-bills/releases/latest/download/batwa-bills-extension.zip), then see [how to install it](https://batwa-bills.vercel.app/extension/)

- **The Chrome extension** opens the official page in a background tab, looks up your bill, and shows the amount, due date and units — on the website or in its own app.
- **The website**, which also installs as an app on phones, fetches the bill and shows it right on the page when the extension is installed. Without the extension it copies your number and opens the official page.

Both are free, have no accounts, ads or tracking, and never send your numbers to us.

> **Unofficial.** Batwa Bills is not affiliated with or endorsed by any biller. It is for checking your own bills, for personal use. See [Terms of the official sites](#terms-of-the-official-sites).

## Billers

| Biller | Extension | Website |
| --- | --- | --- |
| IESCO, LESCO, FESCO, GEPCO, MEPCO, PESCO, HAZECO, HESCO, SEPCO, QESCO, TESCO, AJK Electricity, Sundar | Checks the bill and shows it | Fetches and shows the bill with the extension; otherwise opens the official page |
| K-Electric, SNGPL, SSGC, KWSC, PTCL, WASA (Lahore, Rawalpindi, Faisalabad, Multan, Gujranwala) | Copies the number and opens the official page | Same |

The first group shares one official site, bill.pitc.com.pk, so one checker covers all 13.

## Privacy

- Saved billers live in the browser: `localStorage` on the website, `chrome.storage.local` in the extension. Neither is synced.
- The website and the extension each keep the last amount, bill month and due date on this device so the list can show them. The name and other details on a bill are shown once and not saved.
- A check sends your number from your computer straight to the official site, and only when you click. When you click on the website, the page asks the installed extension to run the check on your device; no server of ours is involved.
- The extension may contact one site, bill.pitc.com.pk. Its content security policy blocks its own pages from contacting anything else.
- The website is static files on Vercel. It has no functions, analytics or cookies. Vercel and GitHub see ordinary request details, such as IP addresses, but never a bill number.

## How a check works

A website cannot read another site's pages, so this part has to be an extension. The website talks to the extension with Chrome's `externally_connectable` messaging; the extension's own app runs the same check directly.

1. `portal-tab.js` opens the official page in a background tab. Requests are made from inside that tab, so they carry the site's own session, as its form would.
2. `ocr.js` reads the code in the image on your computer, with a bundled model and WebAssembly. In the service worker path the model runs in an offscreen page (`offscreen.js`), because service workers may not dynamically import the WebAssembly loader.
3. `pitc.js` submits the form and works out the answer. A misread code is retried with a new one, three tries in total, at least two seconds apart.
4. `parse-pitc.js` finds each value by the label next to it. A value it is not sure of is left out.
5. The result is shown on the website (or in the extension's app) and the tab closes.

Only one check runs at a time, and nothing runs in the background. If anything fails, the link to the official page is still there.

On 31 December 2026 the model read 13 of 13 current codes (4 digits, one from each company), at about 75 ms each on a laptop. On 20 images of the 6-character codes the site used earlier that month, it read 19. The full path — website → extension → official site → bill shown on the page — was checked live against a current IESCO bill.

### Known limits

- The official page does not say whether a bill has been paid, so neither does this.
- Reading was developed against one real bill, a home connection from IESCO. The site has a second layout for some connections (industrial, AJK) that has not been tested with a real bill. If a bill cannot be read, you get a link to it instead. Always go by the official bill.
- It will stop working if the official site changes enough, and will say so.

## Development

You need Node 22 or newer.

```sh
npm ci
npm run build          # makes dist/extension, and updates the offline list in public/sw.js
npm run dev            # the website, at http://localhost:4173
npm test               # logic
npm run test:browser   # the real extension and site in Chromium (first: npx playwright install chromium)
```

To run the extension, open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and choose `dist/extension`.

| Folder | Contents |
| --- | --- |
| `public/` | The website, served as it is. The extension reuses `app.js`, `billers.js`, `store.js`, `ui.js` and `styles.css`; `extension-bridge.js` lets the site ask the extension to check a bill |
| `extension/` | What only the extension has: checking, reading codes (`offscreen.js`), storage, the model |
| `test/` | Tests. All bills in them are made up, and the browser tests never contact the official site |

Run `npm run build` before committing a change to `public/`, or the offline copy goes stale. CI checks this. The site is deployed by hand with `vercel deploy --prod`. Pushing a tag like `v0.2.0` builds the extension and publishes it as a release.

### Adding or removing a biller

Billers are listed in [`public/billers.js`](public/billers.js), with notes on each field. Link only to the biller's own site. To stop automatic checking for a biller, delete its `auto` value and it goes back to opening the official page.

To check another company's bills, add a provider to `extension/checker.js` and its site to `host_permissions`. Please do this only where you can test it with a real bill of your own.

**Never put a real bill, bill number, name or address in an issue, a test or a commit.**

## Terms of the official sites

The code here is open source, but that does not change the terms of the sites it opens. [PITC's terms](https://bill.pitc.com.pk/terms-conditions) allow downloading a bill for personal, non-commercial use only, and restrict use of their names and logos. They were not written with tools like this in mind, and automatic code reading may not be welcome.

So this project shows no ads, uses no logos, keeps no bills, checks only when you ask, and makes each biller easy to remove. You are responsible for how you use it. If you run one of these sites and have a concern, please [open an issue](https://github.com/batwa-app/batwa-bills/issues). None of this is legal advice.

## Licence

[MIT](LICENSE), by [Batwa](https://www.batwa.app). The model is from [ddddocr](https://github.com/sml2h3/ddddocr) (MIT) and runs on [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT). The typeface is Source Serif 4 (OFL). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
