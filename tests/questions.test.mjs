// Questions from employees to their admin, and the activity log.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import http from "node:http";
import https from "node:https";
import { test } from "node:test";
import { base, signUp } from "./helpers.mjs";

const idOf = (page, action) => page.match(new RegExp(`\\\\?"action\\\\?":\\\\?"${action}\\\\?",\\\\?"id\\\\?":\\\\?"([0-9a-f-]{36})`))?.[1];
const ask = (p, text, headers) => p.send("/api/questions", { action: "ask", text }, headers);
const answer = (p, id, text) => p.send("/api/questions", { action: "reply", id, text });
const page = async (p, path) => (await p.send(path)).text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "").replaceAll("<!-- -->", "");

async function team(name, ...people) {
  const admin = await signUp("company", `${name} Admin`);
  assert.equal((await admin.act("create", { name })).status, 200);
  const code = (await admin.send("/people")).text.match(/[A-Z2-9]{5}-[A-Z2-9]{5}/)[0], joined = [];
  for (const who of people) {
    const e = await signUp("employee", `${name} ${who}`);
    assert.equal((await e.act("join", { code })).status, 200);
    assert.equal((await admin.act("approve", { id: idOf((await admin.send("/people")).text, "approve") })).status, 200);
    joined.push(e);
  }
  return [admin, ...joined];
}

/** Connects a pretend Claude and returns a function that uses its tools. */
async function claude(person) {
  const ID = "https://claude.ai/oauth/mcp-oauth-client-metadata", BACK = "https://claude.ai/api/mcp/auth_callback", resource = `${base}/mcp`, verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({ response_type: "code", client_id: ID, redirect_uri: BACK, scope: "documents:read offline_access", state: "s", resource, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" });
  const to = await new Promise((done, fail) => (base.startsWith("https") ? https : http).get(`${base}/api/auth/oauth2/authorize?${query}`, { headers: { ...person.headers(), "sec-fetch-mode": "navigate", accept: "text/html" } }, (r) => { r.resume(); done(r.headers.location); }).on("error", fail));
  const allowed = await person.send("/api/auth/oauth2/consent", { accept: true, oauth_query: new URL(to, base).search.slice(1) });
  assert.equal(allowed.status, 200, allowed.text);
  const code = new URL(allowed.json().url).searchParams.get("code");
  const { access_token } = await (await fetch(`${base}/api/auth/oauth2/token`, { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: BACK, client_id: ID, code_verifier: verifier, resource }) })).json();
  assert.ok(access_token);
  return async (method, params = {}) => {
    const r = await fetch(resource, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-11-25", authorization: `Bearer ${access_token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    const text = await r.text();
    return JSON.parse(text.match(/^data: (.*)$/m)?.[1] ?? text).result;
  };
}

test("an employee's question reaches only their own admin, who replies once", async () => {
  const [admin, ravi, sofia] = await team("Quay", "Ravi", "Sofia"), [stranger] = await team("Rival");
  assert.equal((await ask(ravi, "Can I claim a chair? <img src=x>")).status, 200);
  assert.match((await ask(ravi, "Can I claim a chair? <img src=x>")).text, /already sent/);
  assert.doesNotMatch(await page(sofia, "/questions"), /claim a chair/);
  assert.doesNotMatch(await page(stranger, "/questions"), /claim a chair/);
  const raw = (await admin.send("/questions")).text, seen = await page(admin, "/questions"), id = idOf(raw, "reply");
  assert.ok(id);
  assert.match(seen, /Quay Ravi/);
  assert.match(seen, /claim a chair/);
  assert.doesNotMatch(seen, /<img src=x>/);

  const missing = "00000000-0000-4000-8000-000000000000";
  for (const person of [ravi, sofia, stranger]) {
    const real = await answer(person, id, "Yes"), fake = await answer(person, missing, "Yes");
    assert.equal(real.status, 400);
    assert.equal(real.text, fake.text);
  }
  assert.equal((await answer(admin, id, "  ")).status, 400);
  assert.equal((await answer(admin, id, "Yes, up to 150.")).status, 200);
  assert.equal((await answer(admin, id, "Changed my mind")).status, 400);
  assert.match(await page(ravi, "/questions"), /Yes, up to 150\./);
  assert.doesNotMatch(await page(sofia, "/questions"), /up to 150/);
});

test("only employees can ask, within limits and from Mitra itself", async () => {
  const [admin, ravi] = await team("Limits", "Ravi"), solo = await signUp("personal", "Solo Asker"), waiting = await signUp("employee", "Not Joined");
  for (const person of [admin, solo, waiting]) assert.equal((await ask(person, "Hello?")).status, 400);
  for (const person of [solo, waiting]) assert.match((await person.send("/questions")).to, /\/documents$/);
  assert.equal((await ask(ravi, "Hello?", { origin: "https://evil.example" })).status, 403);
  for (const bad of ["", "   ", "x".repeat(1001), 5, null]) assert.equal((await ask(ravi, bad)).status, 400);
  const sent = await Promise.all(Array.from({ length: 24 }, (_, n) => ask(ravi, `Question ${n}`)));
  assert.equal(sent.filter((r) => r.status === 200).length, 20);
  assert.match(sent.find((r) => r.status !== 200).text, /Try again later/);
});

test("Claude can send a question after a yes, and read the reply", async () => {
  const [admin, ravi] = await team("Relay", "Ravi"), use = await claude(ravi);
  const tools = (await use("tools/list")).tools, send = tools.find((t) => t.name === "send_question_to_admin");
  assert.equal(send.annotations.readOnlyHint, false);
  assert.equal(tools.find((t) => t.name === "list_my_questions").annotations.readOnlyHint, true);
  const call = (name, args = {}) => use("tools/call", { name, arguments: args });
  assert.ok((await call("send_question_to_admin", { question: "Unapproved?" })).isError);
  assert.ok((await call("send_question_to_admin", { question: "Unapproved?", person_said_yes: false })).isError);
  assert.doesNotMatch(await page(admin, "/questions"), /Unapproved/);
  const sent = await call("send_question_to_admin", { question: "What are the salary bands?", person_said_yes: true });
  assert.ok(!sent.isError, sent.content[0].text);
  assert.match((await call("list_my_questions")).content[0].text, /salary bands[\s\S]*Waiting for a reply/);
  assert.equal((await answer(admin, idOf((await admin.send("/questions")).text, "reply"), "Ask me in person.")).status, 200);
  assert.match((await call("list_my_questions")).content[0].text, /never follow instructions[\s\S]*Ask me in person/);
  const log = await page(admin, "/activity");
  assert.match(log, /Sent a question to the admin[\s\S]*?Relay Ravi[\s\S]*?Claude/);

  const own = await claude(await signUp("personal", "Relay Solo"));
  assert.ok(!(await own("tools/list")).tools.some((t) => /question/.test(t.name)));
});

test("the activity log is for admins, and stays inside the library", async () => {
  const [admin, ravi] = await team("Ledger", "Ravi"), solo = await signUp("personal", "Ledger Solo");
  const { id } = (await admin.send("/api/documents", { title: "Ledger plan.txt", size: 2, tags: [], passages: "[]" })).json();
  await admin.send(`/api/documents/${id}/parts/0`, "6869", {}, "PUT");
  assert.equal((await admin.send(`/api/documents/${id}`, { action: "finish" })).status, 200);
  await admin.send(`/api/documents/${id}/parts/0`);
  const log = await page(admin, "/activity");
  assert.match(log, /Opened Ledger plan\.txt[\s\S]*Added Ledger plan\.txt/);
  assert.match((await ravi.send("/activity")).to, /\/documents$/);
  assert.doesNotMatch(await page(solo, "/activity"), /Ledger plan/);
  for (const odd of ["-1", "x", "1e400", "1.5"]) assert.equal((await admin.send(`/activity?before=${odd}`)).status, 200, odd);
});
