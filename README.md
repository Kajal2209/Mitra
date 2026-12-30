# Mitra

A private document library that people connect to their own Claude. Mitra runs no AI: it stores, sorts and searches documents, and decides who may see what.

Live at https://mitra.kajalpaliwal.in

The full plan is in `docs/mitra-plan.html`.

## Working now

- Landing page
- Personal, company and employee accounts with email and password
- Personal library: upload PDF, Word, text and image files, tag them, search the text inside, open, edit and delete
- Claude connection: people add `/mcp` to their own Claude, approve it, and Claude can list, search and read their documents
- Workspaces: employees ask to join with a code, and an admin approves, declines or removes them
- Company documents: admins upload and decide who can open what, by tag or by name. "See as" shows what one employee sees
- Questions: employees can ask their admin, from Mitra or Claude. Activity: admins see who opened what

- Forgotten passwords: a one-time recovery code each person saves, or a one-hour code an admin makes for an employee. Mitra sends no email

Not built yet: ChatGPT and Slack.

## Run it on your computer

Needs Node.js 22.19 or newer.

1. `npm install`
2. Create a file called `.dev.vars` (never share it):
   ```
   BETTER_AUTH_SECRET=any-long-random-text
   BETTER_AUTH_URL=http://localhost:3000
   ```
3. `npm run db:local` creates the local database.
4. `npm run build`, then `npm start`
5. Open http://localhost:3000

While changing the code, use `npm run dev` instead of step 4. It has the same address.

With it running, `npm test` checks accounts, workspaces, libraries, company access, questions and the Claude connection. The Claude tests need the internet.

## Put it online

It uses Cloudflare Workers and D1 on the free plan. From your computer: `npm run db:live`, then `npm run build`, then `npx wrangler deploy --config dist/server/wrangler.json`.

The address is set in `wrangler.jsonc` (`routes` and `BETTER_AUTH_URL`) and in `next.config.ts` (`redirects`). After changing it, everyone signs in again and reconnects Claude.

Every push to `main` is published by Cloudflare (Workers & Pages, mitra, Settings, Builds) with:

- Branch: `main`
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy --config dist/server/wrangler.json`

Run `npm run db:live` yourself before pushing a new file in `migrations/`. `BETTER_AUTH_SECRET` is stored in Cloudflare, never in this repository.

## Claude connection

Better Auth handles the approval (OAuth). Only apps whose details are published at claude.ai or claude.com can ask. The approval page appears every time, documents are read-only, and disconnecting takes effect on Claude's next request. Claude can make 60 requests a minute per person.

An employee's Claude can also send a question to their admin. It is told to ask the person first, but Mitra can't check that it did.

Claude can't reach a copy running on your computer, so test with a real Claude account on the live site.

## Who can open a company document

| Document | Who can open it |
| --- | --- |
| Only open tags | Everyone in the workspace |
| A restricted tag | People given that tag |
| Two restricted tags | People given both |
| "Only people I name" | Those people, whatever its tags |
| No tags | Admins only |

Admins can open everything. The rule is `MAY_OPEN` in `lib/access.ts`, and every page, download and Claude request uses it. Employees' private labels never change access.

## Files and limits

Files are stored in the D1 database in 900 KB pieces. Text is read in the uploader's own browser, including scanned pages and photos (English only, first 25 pages of a scan).

Limits are in `lib/limits.ts`: 10 MB per file and 50 MB or 500 files per library. Uploads stop when the whole database reaches 450 MB, because the free plan allows 500 MB.

## Where things are

- `app/` pages and server addresses
- `components/` forms and page layout
- `lib/auth-options.ts` sign-in rules, `lib/workspace.ts` workspace rules, `lib/documents.ts` library rules, `lib/access.ts` who can open what, `lib/questions.ts` questions and activity
- `lib/read-file.ts` reads text out of uploads
- `lib/claude.ts` what Claude can do, `app/mcp/` the address it calls, `app/connect/` the approval page
- `migrations/` the database tables
- `sample_data/` made-up documents for testing uploads
