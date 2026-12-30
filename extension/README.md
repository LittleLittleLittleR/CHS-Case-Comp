# Scam Check for Gmail

Checks the email you are reading for scam signs and shows a card above it:

- **A label:** "Likely a scam", "Be careful with this email" or "No common scam signs found".
- **The kind of scam**, such as a fake login, a fake job or blackmail, and what to do.
- **The reasons.** Press **Show** beside one to jump to the place in the email.

![A scam email with its warning, reasons and highlights](docs/screenshot.png)

*The picture shows a made-up email on the test page.*

## Install

It is not in the Chrome Web Store, so load it from this folder:

1. Download this repository (**Code**, then **Download ZIP**) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Press **Load unpacked** and choose the `extension` folder.
4. Open or reload Gmail, then open an email.

After you change the code, press the reload arrow on the extension's card in `chrome://extensions`, then reload Gmail.

## Privacy

The email never leaves your browser. The extension makes no network requests, stores nothing, and can only run on `mail.google.com`.

## What it checks

| Part | Examples |
| --- | --- |
| Sender | "DBS Bank" writing from a Gmail address, or from `dbs-secure.top` |
| Links | Shows one site but opens another, imitates a brand (`paypa1.com`), hides behind a short link |
| Attachments | Programs, web pages, and names such as `invoice.pdf.exe` |
| Wording | Asks for passwords, gift cards, fees or secrecy, reports a fake charge, blackmails you |

Each sign has a weight. A total of 3 gives "Be careful" and 5 gives "Likely a scam". Honest companies also write "Dear customer" and "within 24 hours", so signs of that kind are capped at 4 in total. They can say "Be careful", but not "Likely a scam", without a stronger sign.

## Limits

- It knows common tricks in English and a list of about 25 brands. A new or well-written scam can pass, and an honest email can be flagged.
- The test emails are made up. Accuracy on real email has not been measured.
- It can't read text inside pictures or attachments.
- It depends on Gmail's page layout. If Google changes that, the card may stop appearing until `src/gmail.js` is updated.

## How it works

```mermaid
flowchart LR
  G[Open email in Gmail] --> R[gmail.js<br>reads text, links, sender]
  R --> A[analyse.js<br>adds up the signs]
  D[domains.js<br>brands and addresses] --> A
  W[rules.js<br>wording] --> A
  A --> P[panel.js<br>card with reasons]
  A --> H[content.js<br>highlights on the page]
```

`analyse.js` takes plain data and returns plain data, so it runs in tests without a browser. To add a wording rule, add an entry to `src/rules.js` and a sample email to `tests/samples.js`.

## Tests

You need Node 20 or newer.

```bash
cd extension
npm test                          # the rules, no install needed

npm install                       # once, for the browser tests
npx playwright install chromium   # once
npm run test:browser              # the extension in Chromium, on a copy of Gmail's layout
```
