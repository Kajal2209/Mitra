// Workspaces: who can open what, on the website and through Claude alike.
// Needs the internet, because connecting Claude reads its published app details.
import assert from "node:assert/strict";
import { test } from "node:test";
import { add, changed, CLAUDE, connect, form, resource, rpc, signUp, use, visit } from "./helpers.mjs";

const MISSING = "00000000-0000-4000-8000-000000000000";
const html = async (p, query = "") => (await p.send(`/documents${query}`)).text; // everything sent, scripts included
const tagId = (page, name) => page.match(new RegExp(`tag=([0-9a-f]{32}|[0-9a-f-]{36})[^"]*"[^>]*><b>${name}<`))?.[1];
const tags = (p, action, more) => p.send("/api/tags", { action, ...more });
const change = async (p, id, body) => p.send(`/api/documents/${id}`, body.action === "edit" ? { updatedAt: await changed(p, id), ...body } : body);
const ok = (r, status = 200) => assert.equal(r.status, status, r.text);

async function workspace(name) {
  const admin = await signUp("company", `${name} Admin`);
  ok(await admin.act("create", { name }));
  return { admin, name, code: (await admin.send("/people")).text.match(/[A-Z2-9]{5}-[A-Z2-9]{5}/)[0] };
}
/** Joins and is approved. Returns the person with their member id. */
async function join(w, person) {
  ok(await person.act("join", { code: w.code }));
  const page = (await w.admin.send("/people")).text;
  const row = page.slice(page.indexOf(person.email));
  ok(await w.admin.act("approve", { id: row.match(/\\?"action\\?":\\?"approve\\?",\\?"id\\?":\\?"([0-9a-f-]{36})/)?.[1] ?? page.match(/"approve\\?",\\?"id\\?":\\?"([0-9a-f-]{36})/)[1] }));
  const access = (await w.admin.send("/people")).text;
  person.member = access.match(new RegExp(`as=([0-9a-f-]{36})"[^>]*>See as (?:<!-- -->)?${person.name}`))?.[1];
  assert.ok(person.member, "the new employee is on the People page");
  return person;
}
const hire = async (w, name) => join(w, await signUp("employee", name));
const doc = (p, word, tagNames, more) => add(p, `${word}.pdf`, [{ page: 1, heading: "", text: `This page is about ${word} only.` }], tagNames, more);

/** Tries every way in. All of them must agree. */
async function opens(person, token, id, word) {
  const ways = {
    dashboard: (await html(person)).includes(`${word}.pdf`),
    search: /<mark>/.test(await html(person, `?q=${word}`)),
    file: (await person.send(`/api/documents/${id}/parts/0`)).status === 200,
    claudeList: (await use(token, "list_documents")).text.includes(`${word}.pdf`),
    claudeSearch: (await use(token, "search_documents", { query: word })).text.includes(`about ${word} only`),
    claudeRead: (await use(token, "read_document", { id })).text.includes(`about ${word} only`),
  };
  const answers = new Set(Object.values(ways));
  assert.equal(answers.size, 1, `${person.name}, ${word}: ${JSON.stringify(ways)}`);
  return ways.file;
}

test("each access rule holds on the website and in Claude", async () => {
  const w = await workspace("Rules");
  const { admin } = w, ravi = await hire(w, "Ravi Rules"), sofia = await hire(w, "Sofia Rules"), tom = await hire(w, "Tom Rules");
  const docs = {
    aardvark: await doc(admin, "aardvark", ["Handbook"]),
    bison: await doc(admin, "bison", ["Sales"]),
    cheetah: await doc(admin, "cheetah", ["Sales", "Salary"]),
    dingo: await doc(admin, "dingo", ["Salary"], { audience: "named_people", people: [ravi.member] }),
    echidna: await doc(admin, "echidna", []),
    ferret: await doc(admin, "ferret", ["Handbook", "Salary"]),
    gibbon: await doc(admin, "gibbon", ["Handbook"], { audience: "named_people", people: [] }),
  };
  const page = await html(admin), [handbook, sales, salary] = ["Handbook", "Sales", "Salary"].map((n) => tagId(page, n));
  const token = new Map();
  for (const p of [admin, ravi, sofia, tom]) token.set(p, (await connect(p)).access_token);
  const check = async (person, expected) => {
    const seen = await Promise.all(Object.entries(docs).map(async ([word, id]) => (await opens(person, token.get(person), id, word)) && word));
    assert.deepEqual(seen.filter(Boolean), expected, person.name);
  };
  // Tags made while uploading start restricted, with nobody added.
  await check(tom, []);
  ok(await tags(admin, "access", { id: handbook, access: "open" }));
  for (const [id, p] of [[sales, ravi], [sales, sofia], [salary, sofia]]) ok(await tags(admin, "allow", { id, memberId: p.member, allowed: true }));
  await check(admin, Object.keys(docs));
  await check(ravi, ["aardvark", "bison", "dingo"]);
  await check(sofia, ["aardvark", "bison", "cheetah", "ferret"]);
  await check(tom, ["aardvark"]);

  // The next request already follows a change.
  ok(await tags(admin, "allow", { id: salary, memberId: sofia.member, allowed: false }));
  assert.equal(await opens(sofia, token.get(sofia), docs.cheetah, "cheetah"), false);
  assert.equal(await opens(sofia, token.get(sofia), docs.bison, "bison"), true);
  ok(await tags(admin, "access", { id: handbook, access: "restricted" }));
  assert.equal(await opens(tom, token.get(tom), docs.aardvark, "aardvark"), false);
  ok(await change(admin, docs.dingo, { action: "edit", title: "dingo.pdf", note: "", tags: ["Salary"], audience: "named_people", people: [tom.member] }));
  assert.equal(await opens(ravi, token.get(ravi), docs.dingo, "dingo"), false);
  assert.equal(await opens(tom, token.get(tom), docs.dingo, "dingo"), true);
  // An edit that doesn't mention who can open it leaves that alone.
  ok(await change(admin, docs.dingo, { action: "edit", title: "dingo.pdf", note: "new", tags: ["Sales"] }));
  assert.equal(await opens(ravi, token.get(ravi), docs.dingo, "dingo"), false);
});

test("hidden documents and tags leave no trace", async () => {
  const w = await workspace("Quiet"), { admin } = w, ravi = await hire(w, "Ravi Quiet");
  const slip = await doc(admin, "narwhal", ["Zirconium"], { audience: "named_people", people: [ravi.member] });
  const secret = await doc(admin, "okapi", ["Zirconium"], { note: "Obsidian note" });
  const half = await doc(admin, "pangolin", ["Handbook", "Zirconium"]);
  const page = await html(admin), hidden = tagId(page, "Zirconium"), handbook = tagId(page, "Handbook");
  ok(await tags(admin, "access", { id: handbook, access: "open" }));
  const { access_token: token } = await connect(ravi);

  const pages = await Promise.all(["", "?q=narwhal", "?q=okapi", "?q=Zirconium", "?q=Obsidian", `?tag=${hidden}`, `?tag=${handbook}`].map((q) => html(ravi, q)));
  // The person's own search words come back to them, so those are set aside.
  pages.forEach((text, n) => {
    const own = n === 2 ? /okapi(?!\.pdf)/g : n === 3 ? /Zirconium/g : n === 4 ? /Obsidian(?! note)/g : null;
    assert.doesNotMatch(own ? text.replace(own, "") : text, /Zirconium|okapi|pangolin|Obsidian|named_people|"restricted/, `page ${n}`);
  });
  assert.match(pages[0], /narwhal\.pdf/);
  assert.ok(!pages[0].includes(hidden), "not even the hidden tag's id");
  const shape = (t, q) => t.replaceAll(q, "").replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
  assert.equal(shape(await html(ravi, "?q=okapi"), "okapi"), shape(await html(ravi, "?q=xylophone"), "xylophone"));
  assert.equal(shape(await html(ravi, `?tag=${hidden}`), hidden), shape(await html(ravi, `?tag=${MISSING}`), MISSING));

  const said = [];
  const ask = async (name, args) => { const r = await use(token, name, args); said.push(r.text); return r; };
  await ask("list_documents");
  assert.match((await ask("read_document", { id: slip })).text, /about narwhal only/);
  await ask("search_documents", { query: "narwhal" });
  for (const id of [secret, half]) assert.deepEqual(await ask("read_document", { id }), await use(token, "read_document", { id: MISSING }));
  for (const query of ["okapi", "pangolin", "Obsidian", "Zirconium"]) assert.deepEqual(await ask("search_documents", { query }), await use(token, "search_documents", { query: "xylophone" }), query);
  assert.deepEqual(await ask("search_documents", { query: "narwhal", tag: "Zirconium" }), await use(token, "search_documents", { query: "narwhal", tag: "Made up" }));
  const byTag = await use(token, "list_documents", { tag: "Zirconium" });
  assert.equal(byTag.text.replace("Zirconium", "Made up"), (await use(token, "list_documents", { tag: "Made up" })).text);
  assert.doesNotMatch(said.join("\n"), /Zirconium|okapi|pangolin|Obsidian/);

  for (const [path, body, method] of [["/parts/0"], ["", { action: "label", tags: ["x"] }], ["", { action: "edit", title: "x", tags: [] }], ["", { action: "delete" }], ["/parts/0", "ff", "PUT"]]) {
    const real = await ravi.send(`/api/documents/${secret}${path}`, body, {}, method), fake = await ravi.send(`/api/documents/${MISSING}${path}`, body, {}, method);
    assert.equal(real.status, 400);
    assert.equal(real.text, fake.text);
  }
});

test("employees can't manage anything", async () => {
  const w = await workspace("Limits"), { admin } = w, ravi = await hire(w, "Ravi Limits"), tom = await hire(w, "Tom Limits");
  const id = await doc(admin, "quail", ["Sales"]), own = await doc(admin, "raccoon", ["Pay"], { audience: "named_people", people: [ravi.member] });
  const page = await html(admin), sales = tagId(page, "Sales");
  ok(await tags(admin, "allow", { id: sales, memberId: ravi.member, allowed: true }));
  const upload = { title: "mine.txt", size: 2, tags: [], passages: "[]" };
  ok(await ravi.send("/api/documents", upload), 400);
  for (const body of [{ action: "edit", title: "x", tags: [], audience: "tags" }, { action: "delete" }, { action: "finish" }]) for (const d of [id, own]) ok(await change(ravi, d, body), 400);
  ok(await ravi.send(`/api/documents/${id}/parts/0`, "ff", {}, "PUT"), 400);
  ok(await tags(ravi, "access", { id: sales, access: "open" }), 400);
  ok(await tags(ravi, "allow", { id: sales, memberId: tom.member, allowed: true }), 400);
  ok(await tags(ravi, "rename", { id: sales, name: "Mine" }), 400);
  ok(await tags(ravi, "delete", { id: sales }), 400);
  assert.match((await ravi.send("/access")).to, /\/documents$/);
  const peek = await ravi.send(`/documents?as=${tom.member}`);
  assert.ok(peek.to?.endsWith("/documents") || !peek.text.includes("Tom Limits"), "?as= does nothing for employees");
  assert.ok((await html(admin)).includes("quail.pdf"));
  assert.equal(tagId(await html(admin), "Sales"), sales);
  assert.equal((await tom.send(`/api/documents/${id}/parts/0`)).status, 400);
  ok(await tags(visit(), "access", { id: sales, access: "open" }), 401);
  ok(await tags(admin, "access", { id: sales, access: "open" }).then(async () => admin.send("/api/tags", { action: "access", id: sales, access: "restricted" }, { origin: "https://evil.example" })), 403);
});

test("another company's admin can't reach in", async () => {
  const a = await workspace("Alder"), b = await workspace("Birch");
  const ravi = await hire(a, "Ravi Alder"), bea = await hire(b, "Bea Birch");
  const id = await doc(a.admin, "stoat", ["Sales"]);
  const sales = tagId(await html(a.admin), "Sales");
  const { access_token: token } = await connect(b.admin);
  assert.equal(await opens(b.admin, token, id, "stoat"), false);
  for (const [action, more] of [["access", { access: "open" }], ["allow", { memberId: ravi.member, allowed: true }], ["allow", { memberId: bea.member, allowed: true }], ["rename", { name: "X" }], ["delete", {}]]) ok(await tags(b.admin, action, { id: sales, ...more }), 400);
  for (const body of [{ action: "edit", title: "hacked", tags: ["Sales"], audience: "named_people", people: [bea.member] }, { action: "delete" }]) ok(await change(b.admin, id, body), 400);
  assert.match((await b.admin.send(`/documents?as=${ravi.member}`)).to, /\/documents$/);
  ok(await b.admin.act("remove", { id: ravi.member }), 400);

  // Own tag or document, someone else's employee.
  const theirs = await doc(b.admin, "tapir", ["Sales"], { audience: "named_people", people: [ravi.member, bea.member] });
  ok(await tags(b.admin, "allow", { id: tagId(await html(b.admin), "Sales"), memberId: ravi.member, allowed: true }), 400);
  assert.equal((await ravi.send(`/api/documents/${theirs}/parts/0`)).status, 400);
  assert.equal((await bea.send(`/api/documents/${theirs}/parts/0`)).status, 200);
  assert.ok(!(await html(b.admin)).includes(ravi.member), "the outsider wasn't recorded");
  assert.match(await html(a.admin), /stoat\.pdf/);
  // Taking away access with a foreign admin's request must change nothing.
  ok(await tags(a.admin, "allow", { id: sales, memberId: ravi.member, allowed: true }));
  await tags(b.admin, "allow", { id: sales, memberId: ravi.member, allowed: false });
  assert.equal((await ravi.send(`/api/documents/${id}/parts/0`)).status, 200);
});

test("removing someone ends all access, and rejoining doesn't bring it back", async () => {
  const w = await workspace("Exit"), { admin } = w, ravi = await hire(w, "Ravi Exit");
  const named = await doc(admin, "urchin", ["Pay"], { audience: "named_people", people: [ravi.member] }), tagged = await doc(admin, "vole", ["Sales"]);
  ok(await tags(admin, "allow", { id: tagId(await html(admin), "Sales"), memberId: ravi.member, allowed: true }));
  const { access_token: token, refresh_token } = await connect(ravi);
  for (const [id, word] of [[named, "urchin"], [tagged, "vole"]]) assert.equal(await opens(ravi, token, id, word), true);

  ok(await admin.act("remove", { id: ravi.member }));
  assert.equal((await rpc(token, "tools/list")).status, 401);
  assert.equal((await form("/api/auth/oauth2/token", { grant_type: "refresh_token", refresh_token, client_id: CLAUDE, resource })).status, 400);
  for (const id of [named, tagged]) assert.equal((await ravi.send(`/api/documents/${id}/parts/0`)).status, 400);
  assert.doesNotMatch(await html(ravi), /urchin|vole/);
  assert.match((await admin.send(`/documents?as=${ravi.member}`)).to, /\/documents$/);

  await join(w, ravi);
  assert.equal((await rpc(token, "tools/list")).status, 401, "the old connection stays dead");
  const { access_token: fresh } = await connect(ravi);
  for (const [id, word] of [[named, "urchin"], [tagged, "vole"]]) assert.equal(await opens(ravi, fresh, id, word), false);
});

test("deleting a restricted tag can't quietly open a document", async () => {
  const w = await workspace("Tags"), { admin } = w, ravi = await hire(w, "Ravi Tags");
  const id = await doc(admin, "walrus", ["Sales", "Salary"]);
  const page = await html(admin), sales = tagId(page, "Sales"), salary = tagId(page, "Salary");
  ok(await tags(admin, "allow", { id: sales, memberId: ravi.member, allowed: true }));
  const refused = await tags(admin, "delete", { id: salary });
  assert.equal(refused.status, 400);
  assert.match(refused.text, /1 document uses this tag/);
  assert.equal((await ravi.send(`/api/documents/${id}/parts/0`)).status, 400);
  // Renaming keeps the limit too, and a tag no document uses can go.
  ok(await tags(admin, "rename", { id: salary, name: "Pay" }));
  assert.equal((await ravi.send(`/api/documents/${id}/parts/0`)).status, 400);
  ok(await tags(admin, "create", { name: "Unused" }));
  ok(await tags(admin, "delete", { id: tagId(await html(admin), "Unused") }));

  // A new tag starts closed, whether made alone or by editing a document.
  ok(await tags(admin, "access", { id: sales, access: "open" }));
  const other = await doc(admin, "xerus", ["Sales"]);
  assert.equal((await ravi.send(`/api/documents/${other}/parts/0`)).status, 200);
  ok(await change(admin, other, { action: "edit", title: "xerus.pdf", tags: ["Sales", "Brand new"], audience: "tags" }));
  assert.equal((await ravi.send(`/api/documents/${other}/parts/0`)).status, 400);
});

test("private labels stay private and never change access", async () => {
  const w = await workspace("Labels"), { admin } = w, ravi = await hire(w, "Ravi Labels"), sofia = await hire(w, "Sofia Labels");
  const id = await doc(admin, "yak", ["Handbook"]), secret = await doc(admin, "zebu", ["Salary"]);
  ok(await tags(admin, "access", { id: tagId(await html(admin), "Handbook"), access: "open" }));
  ok(await change(ravi, id, { action: "label", tags: ["Marmalade", "Salary"] }));
  ok(await change(ravi, secret, { action: "label", tags: ["Salary"] }), 400);
  const [tr, ts, ta] = await Promise.all([ravi, sofia, admin].map(async (p) => (await connect(p)).access_token));
  assert.equal(await opens(ravi, tr, secret, "zebu"), false, "a label called Salary isn't the Salary tag");
  assert.equal(await opens(ravi, tr, id, "yak"), true);
  assert.equal(await opens(sofia, ts, id, "yak"), true);
  assert.match(await html(ravi), /Marmalade/);
  assert.match((await use(tr, "list_documents", { tag: "marmalade" })).text, /yak\.pdf/);
  for (const [p, token] of [[sofia, ts], [admin, ta]]) {
    assert.doesNotMatch(await html(p), /Marmalade/);
    assert.doesNotMatch((await use(token, "list_documents")).text, /Marmalade/);
    assert.match((await use(token, "list_documents", { tag: "Marmalade" })).text, /tagged Marmalade: 0/);
  }
  const preview = await html(admin, `?as=${ravi.member}`);
  for (const text of [preview, (await admin.send("/access")).text]) assert.doesNotMatch(text, /Marmalade/);
  const label = tagId(await html(ravi), "Marmalade");
  assert.ok(label);
  for (const p of [admin, sofia]) for (const [action, more] of [["rename", { name: "X" }], ["delete", {}], ["access", { access: "open" }], ["allow", { memberId: ravi.member, allowed: true }]]) ok(await tags(p, action, { id: label, ...more }), 400);

  ok(await change(admin, id, { action: "edit", title: "yak.pdf", tags: ["Handbook", "Second"], audience: "tags" }));
  ok(await tags(admin, "access", { id: tagId(await html(admin), "Second"), access: "open" }));
  assert.match(await html(ravi), /Marmalade/);
  // A label alone doesn't count as a tag: with none left, the document is for admins only.
  ok(await change(admin, id, { action: "edit", title: "yak.pdf", tags: [], audience: "tags" }));
  assert.equal(await opens(ravi, tr, id, "yak"), false);
  ok(await tags(ravi, "delete", { id: label }));
});

test("the admin's preview shows what the employee sees", async () => {
  const w = await workspace("Preview"), { admin } = w, ravi = await hire(w, "Ravi Preview");
  await doc(admin, "ibex", ["Handbook"]); await doc(admin, "jackal", ["Salary"]);
  await doc(admin, "kestrel", ["Salary"], { audience: "named_people", people: [ravi.member] });
  ok(await tags(admin, "access", { id: tagId(await html(admin), "Handbook"), access: "open" }));
  const list = (page) => {
    const visible = page.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
    return { names: [...visible.matchAll(/class="name"[^>]*>([^<]+)</g)].map((m) => m[1]), folders: [...visible.matchAll(/tag=[0-9a-f]{32}[^"]*"[^>]*><b>([^<]+)</g)].map((m) => m[1]) };
  };
  for (const q of ["", "q=ibex", "q=jackal", "q=kestrel"]) assert.deepEqual(list(await html(admin, `?as=${ravi.member}&${q}`)), list(await html(ravi, `?${q}`)), q);
  assert.deepEqual(list(await html(ravi)), { names: ["kestrel.pdf", "ibex.pdf"], folders: ["Handbook"] });
  assert.doesNotMatch(await html(admin, `?as=${ravi.member}`), /jackal|Salary/);
});

test("saving a page opened before a restriction was added doesn't undo it", async () => {
  const w = await workspace("Stale"), { admin } = w, ravi = await hire(w, "Ravi Stale");
  const id = await doc(admin, "quokka", ["Handbook"]);
  ok(await tags(admin, "access", { id: tagId(await html(admin), "Handbook"), access: "open" }));
  ok(await ravi.send(`/api/documents/${id}/parts/0`));
  const old = await changed(admin, id);
  assert.ok(old);
  ok(await change(admin, id, { action: "edit", title: "quokka.pdf", tags: ["Handbook", "Confidential"] }));
  for (const updatedAt of [old, undefined, null]) {
    const late = await change(admin, id, { action: "edit", updatedAt, title: "late.pdf", tags: ["Handbook", "Late tag"], audience: "named_people", people: [ravi.member] });
    ok(late, 400);
    assert.match(late.text, /changed after you opened/);
  }
  const page = await html(admin);
  assert.ok(!page.includes("late.pdf") && !page.includes("Late tag"), "nothing from the refused save was kept");
  ok(await ravi.send(`/api/documents/${id}/parts/0`), 400);
  assert.equal(await changed(ravi, id), undefined);
});

test("search order says nothing about documents the person can't open", async () => {
  const me = await signUp("personal", "Order Me"), other = await signUp("personal", "Order Other");
  const [a, b] = ["a", "b"].map((x) => `${x}${Math.random().toString(36).slice(2, 10).replace(/\d/g, "q")}`);
  await add(me, "one.txt", [{ page: null, heading: "", text: `${a} ${a} ${b} here` }]);
  await add(me, "two.txt", [{ page: null, heading: "", text: `${a} ${b} ${b} here` }]);
  await add(me, "three.txt", [{ page: null, heading: "", text: `${a} here` }]);
  await add(me, "four.txt", [{ page: null, heading: "", text: `${b} here` }]);
  const { access_token: token } = await connect(me);
  const order = async () => [
    [...(await use(token, "search_documents", { query: `${a} ${b}` })).text.matchAll(/^## (\w+)\.txt/gm)].map((m) => m[1]),
    [...(await html(me, `?q=${a}+${b}`)).matchAll(/class="name"[^>]*>(\w+)\.txt/g)].map((m) => m[1]),
  ];
  const before = await order();
  assert.deepEqual(before[0].slice(0, 2).sort(), ["one", "two"], "documents with both words come first");
  assert.equal(before[0].length, 4);
  assert.equal(before[1].length, 2);
  for (const word of [a, b]) {
    for (let i = 0; i < 3; i++) await add(other, `${word}${i}.txt`, [{ page: null, heading: "", text: `${word} ${word}` }]);
    assert.deepEqual(await order(), before);
  }
});

test("accented tag names that differ only in capitals stay separate tags", async () => {
  const w = await workspace("Accents"), { admin } = w, ravi = await hire(w, "Ravi Accents");
  const id = await doc(admin, "numbat", ["École", "école"]);
  const open = tagId(await html(admin), "école");
  assert.ok(open && tagId(await html(admin), "École"), "both exist");
  ok(await tags(admin, "access", { id: open, access: "open" }));
  ok(await change(admin, id, { action: "edit", title: "numbat.pdf", note: "new", tags: ["École", "école"] }));
  ok(await ravi.send(`/api/documents/${id}/parts/0`), 400);
});
