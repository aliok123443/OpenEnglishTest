# Vocabulary Studio

Vocabulary Studio turns a multi-book trilingual word bank into printable test sheets and browser-based student practice. Teachers select a book and saved page range, choose a word limit, adjust the 75–115% worksheet scale, optionally compact spacing, and print or download an A4 worksheet. Administrators can create books, upload textbook photos, review Cloudflare Workers AI's English–Russian–Kazakh extraction, and save approved entries to Cloudflare D1.

## Architecture

- Cloudflare Worker serves the API and static application.
- Cloudflare D1 stores words and ready-made page ranges.
- Cloudflare Workers AI reads page photographs and returns structured vocabulary drafts.
- Admin sessions use an HMAC-signed, HttpOnly, Secure, SameSite=Strict cookie.
- PDFMake remains embedded in the single built HTML file, so PDF generation runs in the browser.

## Local development

```bash
npm install
npm run build
npm run db:local
npm run dev
```

Create a gitignored `.dev.vars` file for local admin/import testing:

```dotenv
ADMIN_PASSWORD="local-password"
SESSION_SECRET="a-long-random-local-secret"
```

## Cloudflare setup

The committed `wrangler.jsonc` binds the Worker to the production D1 database. Required Cloudflare secrets:

- `ADMIN_PASSWORD`
- `SESSION_SECRET`
The non-secret `AI_MODEL` defaults to the vision-capable `@cf/meta/llama-4-scout-17b-16e-instruct` model and can be changed to another compatible Workers AI vision model without changing application code.

```bash
npm run db:remote
npm run deploy
```

Never commit `.dev.vars`, `.env`, API keys, passwords, or session secrets.

## Tests

```bash
npm test
npm run test:e2e
```

The browser test applies migrations to a local D1 database, inserts fixture words for pages 47–48, starts Wrangler, and verifies the generator, responsive layout, Practice Centre, and admin login.

## API

- `GET /api/ranges?bookId=1`
- `GET /api/books`
- `GET /api/words?bookId=1&start=47&end=48&limit=20`
- `POST /api/admin/login`
- `GET /api/admin/session`
- `POST /api/admin/extract`
- `POST /api/admin/books`
- `POST /api/admin/words`

AI output is never written directly to D1. An administrator must review and explicitly save it.
