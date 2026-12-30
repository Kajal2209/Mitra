// Runs against a local copy: npm start in one terminal, npm test in another.
import assert from "node:assert/strict";
import { test } from "node:test";

import { base, signUp, visit } from "./helpers.mjs";

async function company(name) {
  const admin = await signUp("company", `${name} Admin`);
  assert.equal((await admin.act("create", { name })).status, 200);
  const code = (await admin.send("/people")).text.match(/[A-Z2-9]{5}-[A-Z2-9]{5}/)[0];
  return { admin, code };
}
const idOf = (page, action) => page.match(new RegExp(`\\\\?"action\\\\?":\\\\?"${action}\\\\?",\\\\?"id\\\\?":\\\\?"([0-9a-f-]{36})`))?.[1];

test("visitors must sign in", async () => {
  for (const path of ["/documents", "/people"]) assert.match((await visit().send(path)).to ?? "", /\/sign-in$/);
  assert.equal((await visit().act("create", { name: "X" })).status, 401);
});

test("a personal account gets a private library and no workspace powers", async () => {
  const p = await signUp("personal", "Pia");
  assert.match((await p.send("/documents")).text, /My documents/);
  assert.equal((await p.act("create", { name: "Sneaky" })).status, 400);
  assert.equal((await p.act("join", { code: "AAAAA-AAAAA" })).status, 400);
  assert.match((await p.send("/people")).to, /\/documents$/);
});

test("an employee sees nothing until approved, and loses access when removed", async () => {
  const { admin, code } = await company("Harbour");
  const e = await signUp("employee", "Ravi");
  assert.match((await e.act("join", { code: "WRONG-CODE2" })).text, /doesn't match a workspace/);
  assert.equal((await e.act("join", { code: code.toLowerCase() })).status, 200);
  assert.match((await e.send("/documents")).text, /Waiting for/);
  assert.equal((await e.act("join", { code })).status, 400);

  const page = (await admin.send("/people")).text;
  assert.ok(page.includes(e.email));
  assert.equal((await admin.act("approve", { id: idOf(page, "approve") })).status, 200);
  assert.match((await e.send("/documents")).text, /your admin shares with you/);
  assert.equal((await admin.act("approve", { id: idOf(page, "approve") })).status, 400, "can't approve twice");

  assert.match((await e.send("/people")).to, /\/documents$/);
  for (const action of ["approve", "decline", "remove", "new-code"]) assert.equal((await e.act(action, { id: "x" })).status, 400, action);

  const member = idOf((await admin.send("/people")).text, "remove");
  assert.equal((await admin.act("remove", { id: member })).status, 200);
  assert.match((await e.send("/documents")).text, /no longer have access/);
});

test("one company can't touch another company's people", async () => {
  const a = await company("Alpha"), b = await company("Beta");
  const e = await signUp("employee", "Sofia");
  await e.act("join", { code: a.code });
  const request = idOf((await a.admin.send("/people")).text, "approve");
  assert.ok(request);
  assert.ok(!(await b.admin.send("/people")).text.includes(e.email));
  assert.equal((await b.admin.act("approve", { id: request })).status, 400);
  assert.equal((await b.admin.act("decline", { id: request })).status, 400);
  await a.admin.act("approve", { id: request });
  const member = idOf((await a.admin.send("/people")).text, "remove");
  assert.ok(member);
  assert.equal((await b.admin.act("remove", { id: member })).status, 400);
  assert.match((await e.send("/documents")).text, /your admin shares with you/);
});

test("a replaced code stops working, and a declined employee can ask again", async () => {
  const { admin, code } = await company("Gamma");
  const e = await signUp("employee", "James");
  assert.equal((await admin.act("new-code")).status, 200);
  assert.equal((await e.act("join", { code })).status, 400);
  const fresh = (await admin.send("/people")).text.match(/[A-Z2-9]{5}-[A-Z2-9]{5}/)[0];
  assert.equal((await e.act("join", { code: fresh })).status, 200);
  assert.equal((await admin.act("decline", { id: idOf((await admin.send("/people")).text, "decline") })).status, 200);
  assert.match((await e.send("/documents")).text, /declined your last request/);
  assert.equal((await e.act("join", { code: fresh })).status, 200);
});

test("other sites and Better Auth's own workspace addresses are blocked", async () => {
  const c = await signUp("company", "Cara");
  assert.equal((await c.act("create", { name: "X" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await c.act("create", { name: "Real" })).status, 200);
  assert.equal((await c.act("create", { name: "Second" })).status, 400);
  assert.equal((await c.send("/api/auth/organization/invite-member", { email: "x@example.com", role: "member" })).status, 404);
  for (const path of ["organization/list", "%6Frganization/list", "Organization/list"]) assert.equal((await c.send(`/api/auth/${path}`)).status, 404, path);
  assert.equal((await c.send("/api/auth/update-user", { accountType: "employee" })).status, 404);
});

test("names are shown as text, never as page code", async () => {
  const c = await signUp("company", "Mallory");
  await c.act("create", { name: "</script><img src=x onerror=alert(1)><!--" });
  const page = (await c.send("/documents")).text;
  assert.ok(page.includes("onerror"), "the name is on the page");
  // Inside a script the name is quoted data. It must not be able to close that script.
  const visible = page.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
  assert.ok(!visible.includes("<img src=x"));
});

test("repeated wrong passwords are slowed down", async () => {
  const p = await signUp("personal", "Rita");
  const v = visit(), seen = [];
  for (let i = 0; i < 6; i++) seen.push((await v.send("/api/auth/sign-in/email", { email: p.email, password: "not the password" })).status);
  assert.equal(seen[0], 401);
  assert.equal(seen.at(-1), 429);
});
