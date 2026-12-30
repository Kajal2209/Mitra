// Forgotten passwords: a person's own recovery code, and an admin's code for an employee.
import assert from "node:assert/strict";
import { test } from "node:test";
import { connect, rpc, signUp, visit } from "./helpers.mjs";

const OLD = "correct horse battery", NEW = "a brand new password";
const code = (p, body, headers) => p.send("/api/recovery", body, headers);
const reset = (email, value, password = NEW, v = visit(), headers) => v.send("/api/reset", { email, code: value, password }, headers);
const signIn = async (email, password) => (await visit().send("/api/auth/sign-in/email", { email, password })).status;
const own = async (p) => { const r = await code(p, { action: "own", password: OLD }); assert.equal(r.status, 200, r.text); return r.json().code; };
const idOf = (page, action, near = "") => page.slice(page.indexOf(near)).match(new RegExp(`\\\\?"action\\\\?":\\\\?"${action}\\\\?",\\\\?"id\\\\?":\\\\?"([0-9a-f-]{36})`))?.[1];

async function team(name) {
  const admin = await signUp("company", `${name} Admin`), employee = await signUp("employee", `${name} Employee`);
  assert.equal((await admin.act("create", { name })).status, 200);
  const page = (await admin.send("/people")).text;
  assert.equal((await employee.act("join", { code: page.match(/[A-Z2-9]{5}-[A-Z2-9]{5}/)[0] })).status, 200);
  assert.equal((await admin.act("approve", { id: idOf((await admin.send("/people")).text, "approve") })).status, 200);
  const member = (await admin.send("/people")).text.match(/as=([0-9a-f-]{36})"/)[1];
  return { admin, employee, member };
}

test("a recovery code sets a new password once, and signs everything else out", async () => {
  const p = await signUp("personal", "Remi Forgot");
  assert.match((await p.send("/documents")).text, /Save a recovery code/);
  const { access_token: token } = await connect(p);
  assert.equal((await rpc(token, "tools/list")).status, 200);
  const first = await own(p), second = await own(p);
  assert.match(second, /^([A-Z2-9]{5}-){3}[A-Z2-9]{5}$/);
  assert.doesNotMatch((await p.send("/documents")).text, /Save a recovery code/);
  assert.equal((await reset(p.email, first)).status, 400, "a replaced code is dead");
  assert.equal((await reset(p.email, second, "short")).status, 400);
  assert.equal(await signIn(p.email, OLD), 200, "nothing changed yet");
  assert.equal((await reset(p.email.toUpperCase(), ` ${second.toLowerCase().replaceAll("-", " ")} `)).status, 200);
  assert.equal(await signIn(p.email, OLD), 401);
  assert.equal(await signIn(p.email, NEW), 200);
  assert.match((await p.send("/documents")).to ?? "", /sign-in/, "old sign-ins end");
  assert.equal((await rpc(token, "tools/list")).status, 401, "Claude is disconnected");
  assert.equal((await reset(p.email, second, OLD)).status, 400, "the code works once");
});

test("two people using one code at the same moment can't both win", async () => {
  const p = await signUp("personal", "Rafa Race"), value = await own(p);
  const results = await Promise.all(["first new password", "other new password"].map((pw) => reset(p.email, value, pw)));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
});

test("codes need the right account, password and site", async () => {
  const p = await signUp("personal", "Rosa Right"), q = await signUp("personal", "Rob Other"), value = await own(p);
  assert.equal((await code(p, { action: "own", password: "not my password" })).status, 400);
  assert.equal((await code(visit(), { action: "own", password: OLD })).status, 401);
  assert.equal((await reset(q.email, value)).status, 400);
  const unknown = await reset("nobody@example.com", value), wrong = await reset(p.email, "AAAAA-AAAAA-AAAAA-AAAAA");
  assert.equal(unknown.text, wrong.text, "the answer doesn't say whether an account exists");
  assert.equal((await reset(p.email, "")).status, 400);
  assert.equal((await reset(p.email, value, NEW, visit(), { origin: "https://evil.example" })).status, 403);
  assert.equal((await reset(p.email, value)).status, 200);
});

test("an admin can reset their own employees only", async () => {
  const a = await team("Reset One"), b = await team("Reset Two");
  const lone = await signUp("personal", "Lone Reset");
  for (const who of [a.employee, b.admin, lone]) assert.equal((await code(who, { action: "employee", id: a.member })).status, 400);
  const made = await code(a.admin, { action: "employee", id: a.member });
  assert.equal(made.status, 200, made.text);
  assert.equal((await reset(a.admin.email, made.json().code)).status, 400);
  assert.equal((await reset(a.employee.email, made.json().code)).status, 200);
  assert.equal(await signIn(a.employee.email, NEW), 200);
  assert.match((await a.admin.send("/activity")).text, /Made a password reset code/);
  // A code stops working when the person leaves the workspace.
  const late = (await code(b.admin, { action: "employee", id: b.member })).json().code;
  assert.equal((await b.admin.act("remove", { id: b.member })).status, 200);
  assert.equal((await reset(b.employee.email, late)).status, 400);
});

test("repeated tries are slowed down", async () => {
  const p = await signUp("personal", "Rita Tries"), v = visit(), seen = [];
  for (let i = 0; i < 11; i++) seen.push((await reset(p.email, "WRONG", NEW, v)).text);
  assert.match(seen[9], /don't match/);
  assert.match(seen[10], /Too many tries/);
  for (let i = 0; i < 5; i++) await code(p, { action: "own", password: "wrong password" });
  assert.match((await code(p, { action: "own", password: OLD })).text, /Too many tries/);
});
