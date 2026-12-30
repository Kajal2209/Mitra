# Mitra

A private document library that people connect to their own Claude. Mitra runs no AI, apart from optional short answers in Slack: it stores, sorts and searches documents, and decides who may see what.

Live at https://mitra.kajalpaliwal.in

The full plan is in `docs/mitra-plan.html`.

## Working now

- Landing page
- Personal, company and employee accounts with email and password
- Personal library: upload PDF, Word, text and image files, tag them, search the text inside, open, edit and delete
- Claude and ChatGPT: people add `/mcp` to their own account, approve it, and it can list, search and read their documents
- Workspaces: employees ask to join with a code, and an admin approves, declines or removes them
- Company documents: admins upload and decide who can open what, by tag or by name. "See as" shows what one employee sees
- Questions: employees can ask their admin, from Mitra or Claude. Activity: admins see who opened what

- Forgotten passwords: a one-time recovery code each person saves, or a one-hour code an admin makes for an employee. Mitra sends no email

- Connections page: connect and disconnect Claude, ChatGPT and Slack, and see what each has read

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

To run the tests, run `npm run build`, then `node tests/server.mjs` in one terminal and `MITRA_URL=http://localhost:3100 npm test` in another. They check accounts, workspaces, libraries, company access, questions, password reset, Claude, ChatGPT and Slack, with their own database and a stand-in for the AI. The Claude tests need the internet.

Running Mitra on your computer needs `npx wrangler login`, because short answers use Cloudflare's AI.

## Put it online

It uses Cloudflare Workers and D1 on the free plan. From your computer: `npm run db:live`, then `npm run build`, then `npx wrangler deploy --config dist/server/wrangler.json`.

The address is set in `wrangler.jsonc` (`routes` and `BETTER_AUTH_URL`) and in `next.config.ts` (`redirects`). After changing it, everyone signs in again and reconnects Claude.

Every push to `main` is published by Cloudflare (Workers & Pages, mitra, Settings, Builds) with:

- Branch: `main`
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy --config dist/server/wrangler.json`

Run `npm run db:live` yourself before pushing a new file in `migrations/`. `BETTER_AUTH_SECRET` is stored in Cloudflare, never in this repository.

## Claude connection

Better Auth handles the approval (OAuth). Only Claude (details published at claude.ai or claude.com) and ChatGPT can ask. The approval page appears every time, documents are read-only, and disconnecting takes effect on Claude's next request. Claude can make 60 requests a minute per person.

An employee's Claude can also send a question to their admin. It is told to ask the person first, but Mitra can't check that it did.

Claude can't reach a copy running on your computer, so test with a real Claude account on the live site.

ChatGPT uses the same address. OpenAI lists custom connections for Business, Enterprise and Edu plans. `chatgpt.com` refuses requests from Cloudflare Workers, so each build saves a copy of ChatGPT's public details and keys in `lib/chatgpt.json`. If ChatGPT stops connecting, publish again to refresh them.

## Slack

`/mitra how much leave do I get?` looks for an answer in the person's own documents, `/mitra find dental cover` shows the lines with those words, `/mitra list` shows their newest ones, and `/mitra ask ...` sends an employee's question to their admin. Only the person who typed sees the answer. To switch it on:

1. At https://api.slack.com/apps choose Create New App, From a manifest, pick your Slack workspace, and paste `slack/manifest.json`.
2. Choose Install to Workspace.
3. Under Basic Information, copy the Signing Secret. Run `npx wrangler secret put SLACK_SIGNING_SECRET --name mitra` and paste it when asked. Never put it in this repository.
4. Each person opens Connections in Mitra, makes a Slack code, and types it in Slack.

This works in the one Slack workspace that created the app. Offering it to others needs Slack's sign-in flow, which isn't built.

### Short answers

Without AI, Slack shows the closest lines. The owner of a personal library, or a workspace admin, can turn on short written answers on the Connections page. `lib/answers.ts` then sends the question, and text that person may open, to `gpt-oss-20b` on Cloudflare Workers AI. Nothing else in Mitra uses AI.

The free plan allows 10,000 neurons a day for the whole account, roughly 190 answers. After that Cloudflare refuses rather than charging, and Slack shows the closest lines. Each person gets 20 answers a day. If answers stop working, check that Cloudflare hasn't retired the model.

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
- `lib/claude.ts` what Claude and ChatGPT can do, `lib/slack.ts` the Slack command, `lib/answers.ts` its short answers, `app/mcp/` the address it calls, `app/connect/` the approval page
- `migrations/` the database tables
- `sample_data/` made-up documents for testing uploads
