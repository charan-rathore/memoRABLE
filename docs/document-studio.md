# Private document studio

Open `/`, choose a document or paste text. The Alpine example runs through the same parser as an imported Markdown file. Click any highlight to compare the display text with the originating block and edit the wording. A checkmark includes a passage. The page controls step through one postcard per selection. Emails and sheets include the full selection.

The engineering journal and original workbench remain at `/workspace`. Existing `/#workspace` and `/today` links lead there. The studio's local-only guarantee applies to its import path. The original workbench has separate optional integrations.

## What runs locally

1. The browser reads text, Markdown or memoRABLE schema v1 JSON, up to 1 MiB of UTF-8 text. Text PDFs are limited to 20 MiB, the first 40 pages and 1 MiB of extracted text. PDF.js reconstructs layout using its local worker. Images and OCR are disabled. Scans need a text layer.
2. An isolated worker runs the existing deterministic parser. It groups the document using headings and meaning, then extracts signals, decisions, dates, risks, tasks and a summary. A newer import cancels older analysis. The document currently displayed stays intact after an unsuccessful import.
3. Balanced brief selects across categories. Numbers first ranks signals with measured values above descriptive headings. Decisions & tasks prioritizes action items. These are heuristics. Source excerpts describe a block and may omit details. Check negation, dates and amounts against the full original before sharing.
4. Canvas paints the postcard at 2400 × 1520 pixels. If the passage will not fit, edit it before exporting. Email uses inline styles and escaped text. The workbook contains a filtered Highlights sheet with frozen headers. Values use string cells to preserve formatting and prevent formula interpretation. Rejected passages and raw excerpts are excluded from these outputs. The sheet includes source locations.
5. Files, content and edits are held in memory. Reload or clear the document to discard the session. The studio loads same-origin code assets and may need the network on first use. It does not call the extraction API, Docling, an AI provider or a third-party OCR service. Browser extensions, clipboard synchronization and exported files are outside the app’s control.

## Agent-compatible designs

Open Templates to save a recipe in the browser or download a reusable JSON file. Only explicit saves write to local storage under `memorable.studio.designs.v1`. The library holds up to 24 designs. Importing a design updates the current selection without replacing any edited text. Every subsequent document uses the active recipe until reload.

Give an agent the following instruction, without sending a document.

> Return one JSON object using version 1 of the memoRABLE recipe. Choose a format, a theme, a priority and a count for a weekly operating review. Return only the five allowed keys. No extra text or executable content.

```json
{"version":1,"theme":"orbit","focus":"delivery","format":"email","count":5}
```

| Field | Allowed values |
| --- | --- |
| version | 1 |
| theme | alpine, orbit, press |
| focus | digest, delivery, numbers |
| format | postcard, email, sheet |
| count | Integer from 1 to 12 |

The user imports this object as a JSON file in Templates. The schema rejects unknown properties. An agent cannot trigger sharing or run arbitrary HTML through this interface.

## Gmail handoff

Without OAuth, choose Email → Gmail → Copy email, open Gmail and paste the formatted message. The copy action places HTML and a plain-text alternative on the clipboard. The Gmail link contains no document text. Copy the subject separately or download a local .eml file. Gmail can adjust styles when pasting.

For the optional direct draft action, enable the Gmail API in your Google Cloud project. Create a Web application OAuth client, register the exact callback URL, and configure the consent screen and authorized test users. Review Google's [scope and verification requirements](https://developers.google.com/workspace/gmail/api/auth/scopes) before opening access to the public. The `gmail.compose` scope is restricted and permits sending. This app calls [drafts.create](https://developers.google.com/workspace/gmail/api/guides/drafts) only and adds no recipient.

| Variable | Example or location |
| --- | --- |
| NEXT_PUBLIC_GMAIL_CLIENT_ID | OAuth web client ID available at build time |
| GMAIL_CLIENT_SECRET | Server environment only |
| GMAIL_ORIGIN | https://studio.example.org without a trailing slash |
| Authorized redirect URI | https://studio.example.org/gmail/callback |

Use the same origin for the browser and callback. For local development the origin can be http://localhost:3000. Rebuild after configuring the public client ID. Leave all three unset to use copy and file export alone.

After explicit review and consent, a new tab handles Google authorization. The studio uses an ephemeral state channel and PKCE. The same-origin token endpoint exchanges the code and verifier, returns a non-cacheable short-lived access token and discards any refresh token. Configure hosting logs to redact callback query parameters and token endpoint bodies. The browser sends the reviewed subject and body directly to Gmail. No attachment or raw source is submitted. If a request fails after submission, inspect Gmail Drafts before retrying. Nothing automatically retries or sends.

## Verification

Run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`. With the production server running, use `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 npx playwright test studio.spec.ts` to exercise both viewport projects. The browser tests reject unexpected outbound requests during import. Unit tests stub account authorization and the draft endpoint. A real Google account test still requires a configured client and an explicitly approved test draft.
