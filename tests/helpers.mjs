import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import http from "node:http";
import https from "node:https";

export const base = process.env.MITRA_URL ?? "http://localhost:3000";
const run = Date.now().toString(36);
let visitor = 0;

/** A browser-like visitor with their own cookies and network address. */
export function visit() {
  const ip = `10.${Date.now() % 250}.${Math.floor(Math.random() * 250)}.${++visitor}`;
  let cookie = "";
  const send = async (path, body, headers = {}, method = body ? "POST" : "GET") => {
    const response = await fetch(base + path, {
      method, redirect: "manual",
      headers: { origin: base, "cf-connecting-ip": ip, cookie, ...(body && { "content-type": "application/json" }), ...headers },
      body: typeof body === "string" ? body : body && JSON.stringify(body),
    });
    const set = response.headers.getSetCookie();
    if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
    const text = await response.text();
    return { status: response.status, text, to: response.headers.get("location"), json: () => JSON.parse(text) };
  };
  return { send, headers: () => ({ cookie, "cf-connecting-ip": ip }), act: (action, more, headers) => send("/api/workspace", { action, ...more }, headers) };
}

export async function signUp(accountType, name) {
  const person = visit();
  const email = `${name.toLowerCase().replaceAll(" ", ".")}.${run}@example.com`;
  const r = await person.send("/api/auth/sign-up/email", { name, email, password: "correct horse battery", accountType });
  assert.equal(r.status, 200, r.text);
  return { ...person, email, name };
}

// Acting as Claude
export const CLAUDE = "https://claude.ai/oauth/mcp-oauth-client-metadata", BACK = "https://claude.ai/api/mcp/auth_callback";
export const resource = `${base}/mcp`;
export const form = (path, fields) => fetch(base + path, { method: "POST", body: new URLSearchParams(fields) });

export function start(more = {}) {
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({ response_type: "code", client_id: CLAUDE, redirect_uri: BACK, scope: "documents:read offline_access", state: "s1", resource, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", ...more });
  return { verifier, path: `/api/auth/oauth2/authorize?${query}` };
}
/** Opens a page the way a browser does. Node's fetch can't send these headers. */
export const go = (person, path) => new Promise((done, fail) => {
  const headers = { ...person.headers(), "sec-fetch-mode": "navigate", accept: "text/html" };
  (base.startsWith("https") ? https : http).get(base + path, { headers }, async (r) => done({ status: r.statusCode, to: r.headers.location, text: (await r.toArray()).join("") })).on("error", fail);
});
export async function approve(person, accept = true) {
  const { verifier, path } = start();
  const asked = await go(person, path);
  assert.equal(asked.status, 302, asked.text);
  const page = new URL(asked.to, base);
  assert.equal(page.pathname, "/connect", asked.to);
  const oauth_query = page.search.slice(1);
  const done = await person.send("/api/auth/oauth2/consent", { accept, oauth_query });
  assert.equal(done.status, 200, done.text);
  return { verifier, oauth_query, back: new URL(done.json().url) };
}
export async function connect(person) {
  const { verifier, back } = await approve(person);
  assert.equal(back.origin + back.pathname, BACK);
  assert.equal(back.searchParams.get("state"), "s1");
  const code = back.searchParams.get("code");
  const fields = { grant_type: "authorization_code", code, redirect_uri: BACK, client_id: CLAUDE, code_verifier: verifier, resource };
  const r = await form("/api/auth/oauth2/token", fields);
  const token = await r.json();
  assert.equal(r.status, 200, JSON.stringify(token));
  return { ...token, fields };
}
let n = 0;
export async function rpc(token, method, params = {}) {
  const r = await fetch(resource, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-11-25", ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }) });
  const text = await r.text();
  return { status: r.status, headers: r.headers, text, result: r.ok ? JSON.parse(text.match(/^data: (.*)$/m)?.[1] ?? text).result : null };
}
export async function use(token, name, args = {}) {
  const { result, status, text } = await rpc(token, "tools/call", { name, arguments: args });
  assert.equal(status, 200, text);
  return { text: result.content[0].text, failed: result.isError === true };
}
export async function add(person, title, passages, tags = [], more = {}) {
  const r = await person.send("/api/documents", { ...more, title, size: 2, tags, passages: JSON.stringify(passages), textStatus: "ready" });
  assert.equal(r.status, 200, r.text);
  const { id } = r.json();
  assert.equal((await person.send(`/api/documents/${id}/parts/0`, "6869", {}, "PUT")).status, 200);
  assert.equal((await person.send(`/api/documents/${id}`, { action: "finish" })).status, 200);
  return id;
}
/** When a document last changed, as the dashboard tells whoever may edit it. */
export async function changed(person, id) {
  return (await person.send("/documents")).text.match(new RegExp(`"id\\\\?":\\\\?"${id}\\\\?".*?updatedAt\\\\?":\\\\?"([^"\\\\]+)`))?.[1];
}
