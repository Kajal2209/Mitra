// Personal libraries: files, tags, search, and keeping other people out.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { changed, signUp, visit } from "./helpers.mjs";

const PART = 900 * 1024;
const start = (p, more = {}) => p.send("/api/documents", { title: "notes.txt", size: 5, tags: [], passages: "[]", ...more });
async function add(p, title, text, tags = [], data = Buffer.from(text)) {
  const r = await start(p, { title, size: data.length, tags, passages: JSON.stringify([{ page: 1, heading: "", text }]) });
  assert.equal(r.status, 200, r.text);
  const { id } = r.json();
  for (let n = 0; n * PART < data.length; n++) {
    const part = await p.send(`/api/documents/${id}/parts/${n}`, data.subarray(n * PART, (n + 1) * PART).toString("hex"), {}, "PUT");
    assert.equal(part.status, 200, part.text);
  }
  assert.equal((await p.send(`/api/documents/${id}`, { action: "finish" })).status, 200);
  return id;
}
const page = async (p, query = "") => (await p.send(`/documents${query}`)).text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
const tagId = (html, name) => html.match(new RegExp(`tag=([0-9a-f]{32}|[0-9a-f-]{36})"[^>]*><b>${name}<`))?.[1];

test("a large file comes back exactly as it was", async () => {
  const p = await signUp("personal", "Lena");
  const data = randomBytes(PART * 2 + 12345);
  const id = await add(p, "scan.png", "hello", [], data);
  const parts = [];
  for (let n = 0; n < 3; n++) parts.push(Buffer.from((await p.send(`/api/documents/${id}/parts/${n}`)).text, "hex"));
  assert.ok(Buffer.concat(parts).equals(data));
});

test("search looks inside files, and in names, tags and notes", async () => {
  const p = await signUp("personal", "Sam");
  await add(p, "policy.pdf", "Routine dental check-ups are covered twice a year.", ["Health"]);
  await add(p, "lease.pdf", "The tenant pays rent monthly.", ["Home"]);
  const inside = await page(p, "?q=dental+checks");
  assert.match(inside, /policy\.pdf/);
  assert.match(inside, /<mark>dental<\/mark>/);
  assert.doesNotMatch(inside, /lease\.pdf/);
  assert.match(await page(p, "?q=home"), /lease\.pdf/);
  for (const odd of ['"', "NEAR(", "a* OR b", "%27--", "-", "\u0001"]) assert.equal((await p.send(`/documents?q=${encodeURIComponent(odd)}`)).status, 200, odd);
});

test("tags can be made, renamed, moved and deleted without losing documents", async () => {
  const p = await signUp("personal", "Tia");
  const id = await add(p, "a.txt", "alpha", ["Tax", "tax", " Car "]);
  let html = await page(p);
  assert.equal([...html.matchAll(/<b>(Tax|tax)<\/b>/g)].length, 1, "capital letters don't make a second tag");
  const tax = tagId(html, "tax") ?? tagId(html, "Tax");
  assert.match(await page(p, `?tag=${tax}`), /a\.txt/);
  assert.equal((await p.send("/api/tags", { action: "rename", id: tax, name: "car" })).status, 400);
  assert.equal((await p.send("/api/tags", { action: "rename", id: tax, name: "Money" })).status, 200);
  assert.equal((await p.send(`/api/documents/${id}`, { action: "edit", updatedAt: await changed(p, id), title: "b.txt", note: "Renews in April", tags: ["Money", "New one"] })).status, 200);
  html = await page(p);
  assert.match(html, /b\.txt[\s\S]*Renews in April/);
  assert.ok(tagId(html, "New one"));
  assert.doesNotMatch(await page(p, `?tag=${tagId(html, "Car")}`), /b\.txt/);
  assert.equal((await p.send("/api/tags", { action: "delete", id: tax })).status, 200);
  assert.match(await page(p), /b\.txt/);
});

test("nobody else can see, change or find a document", async () => {
  const owner = await signUp("personal", "Olive"), other = await signUp("personal", "Nosy"), boss = await signUp("company", "Boss");
  const id = await add(owner, "secret.txt", "The zanzibar password hint", ["Private"]);
  const tag = tagId(await page(owner), "Private");
  const missing = "00000000-0000-4000-8000-000000000000";
  for (const person of [other, boss]) {
    for (const [path, body, method] of [["/parts/0"], ["/parts/0", "ff", "PUT"], ["", { action: "edit", title: "hacked", tags: ["Private"] }], ["", { action: "finish" }], ["", { action: "delete" }]]) {
      const real = await person.send(`/api/documents/${id}${path}`, body, {}, method), fake = await person.send(`/api/documents/${missing}${path}`, body, {}, method);
      assert.equal(real.status, 400, path);
      assert.equal(real.text, fake.text, "a real document looks the same as a missing one");
    }
    for (const action of ["rename", "delete"]) assert.equal((await person.send("/api/tags", { action, id: tag, name: "Mine" })).status, 400);
  }
  assert.doesNotMatch(await page(other, "?q=zanzibar"), /secret|<mark>/);
  assert.doesNotMatch(await page(other, `?tag=${tag}`), /secret/);
  assert.equal((await visit().send(`/api/documents/${id}/parts/0`)).status, 401);
  assert.match(await page(owner, "?q=zanzibar"), /secret\.txt/);
});

test("a deleted document is gone from search and storage", async () => {
  const p = await signUp("personal", "Dee");
  const id = await add(p, "old.txt", "quokka facts");
  assert.match(await page(p, "?q=quokka"), /old\.txt/);
  assert.equal((await p.send(`/api/documents/${id}`, { action: "delete" })).status, 200);
  assert.doesNotMatch(await page(p, "?q=quokka"), /old\.txt/);
  assert.equal((await p.send(`/api/documents/${id}/parts/0`)).status, 400);
});

test("bad and unfinished uploads are refused and never shown", async () => {
  const p = await signUp("personal", "Uma");
  for (const bad of [{ title: "page.html" }, { title: "run.exe" }, { size: 0 }, { size: 1.5 }, { size: 10 * 1024 * 1024 + 1 }, { passages: "{not json" }, { tags: Array.from({ length: 21 }, (_, n) => `t${n}`) }])
    assert.equal((await start(p, bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  const { id } = (await start(p, { title: "half.txt", size: PART + 10 })).json();
  const put = (n, hex) => p.send(`/api/documents/${id}/parts/${n}`, hex, {}, "PUT");
  assert.equal((await put(0, "zz")).status, 400);
  assert.equal((await put(2, "ff")).status, 400);
  assert.equal((await put(-1, "ff")).status, 400);
  assert.equal((await put(0, "ff")).status, 200);
  assert.equal((await p.send(`/api/documents/${id}`, { action: "finish" })).status, 400);
  assert.doesNotMatch(await page(p), /half\.txt/);
});

test("a library can't grow past its limit", async () => {
  const p = await signUp("personal", "Max");
  for (let n = 0; n < 5; n++) assert.equal((await start(p, { size: 10 * 1024 * 1024 })).status, 200);
  const r = await start(p, { size: 1 });
  assert.equal(r.status, 400);
  assert.match(r.text, /library is full/);
});

test("other sites can't change documents", async () => {
  const p = await signUp("personal", "Eve");
  assert.equal((await p.send("/api/documents", { title: "a.txt", size: 1 }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await p.send("/api/tags", { action: "create", name: "X" }, { origin: "https://evil.example" })).status, 403);
});
