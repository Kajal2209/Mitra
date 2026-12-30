// The Slack command, ChatGPT's connection, and the Connections page.
// The Slack tests need the server from tests/server.mjs.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import http from "node:http";
import { test } from "node:test";
import { add, base, connect, form, go, resource, signUp, start, use } from "./helpers.mjs";

const SECRET = "test-signing-secret";
const TEAM = `T${Date.now()}`;
let n = 0;
const slackUser = () => `U${Date.now()}${++n}`;
async function signed(fields, { secret = SECRET, time = Math.floor(Date.now() / 1000), change = "" } = {}) {
  const raw = new URLSearchParams(fields).toString();
  const signature = `v0=${createHmac("sha256", secret).update(`v0:${time}:${raw}`).digest("hex")}`;
  const r = await fetch(`${base}/api/slack`, { method: "POST", body: raw + change, headers: { "content-type": "application/x-www-form-urlencoded", "x-slack-request-timestamp": String(time), "x-slack-signature": signature } });
  const text = await r.text();
  return { status: r.status, text, json: () => JSON.parse(text) };
}
async function say(user, text, team = TEAM, more = {}) {
  const r = await signed({ ...more, team_id: team, user_id: user, user_name: "someone", command: "/mitra", text });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json().response_type, "ephemeral", "only the person who typed sees the answer");
  return r.json().text;
}
const code = async (p) => { const r = await p.send("/api/connections", { action: "slack-code" }); assert.equal(r.status, 200, r.text); return r.json().code; };
async function linked(p) { const user = slackUser(); assert.match(await say(user, `connect ${await code(p)}`), /^Connected/); return user; }
const idOf = (page, action) => page.match(new RegExp(`\\\\?"action\\\\?":\\\\?"${action}\\\\?",\\\\?"id\\\\?":\\\\?"([0-9a-f-]{36})`))?.[1];

test("only requests signed by Slack are answered", async () => {
  const fields = { team_id: TEAM, user_id: "U1", text: "help" };
  assert.equal((await signed(fields)).status, 200);
  assert.equal((await signed(fields, { secret: "guess" })).status, 401);
  assert.equal((await signed(fields, { change: "&user_id=U2" })).status, 401);
  for (const minutes of [-6, 6]) assert.equal((await signed(fields, { time: Math.floor(Date.now() / 1000) + minutes * 60 })).status, 401);
  assert.equal((await fetch(`${base}/api/slack`, { method: "POST", body: "text=help" })).status, 401);
});

test("Slack finds only that person's documents, after they connect it", async () => {
  const maya = await signUp("personal", "Maya Slack"), ravi = await signUp("personal", "Ravi Slack");
  await add(maya, "Health <policy>.pdf", [{ page: 3, heading: "", text: "Dental check-ups <!channel> are covered & free twice a year." }], ["Health"]);
  await add(ravi, "Secret.pdf", [{ page: 1, heading: "", text: "The dental zebra is hidden." }]);
  const user = slackUser();
  assert.match(await say(user, "dental"), /Connect Slack to your Mitra account first/);
  const value = await code(maya);
  assert.match(await say(user, `connect ${value}`), /^Connected/);
  assert.match(await say(slackUser(), `connect ${value}`), /isn't right/, "a code works once");
  const found = await say(user, "dental");
  assert.match(found, /\*Health &lt;policy&gt;\.pdf\*, page 3\n&gt; Dental check-ups &lt;!channel&gt; are covered &amp; free/);
  assert.doesNotMatch(found, /zebra|Secret/);
  assert.equal(await say(user, "zebra"), await say(user, "unicorn"), "hidden and missing look the same");
  assert.match(await say(user, "list"), /Health &lt;policy&gt;/);
  assert.match(await say(user, ""), /What you can type/);
  assert.match(await say(user, "dental", "TOTHER"), /Connect Slack/, "the same user id in another Slack is someone else");
  const page = (await maya.send("/connections")).text;
  assert.match(page, /aria-label="Slack"[\s\S]*?✓ Connected/);
  assert.match(page, /What your apps have read[\s\S]*?Health &lt;policy&gt;\.pdf[\s\S]*?Slack/);
  assert.match((await maya.send("/activity")).text, /Read parts of[\s\S]*?Slack/);
  assert.equal((await maya.send("/api/connections", { action: "slack-off" })).status, 200);
  assert.match(await say(user, "dental"), /Connect Slack/);
});

test("wrong Slack codes are slowed down, and a password reset disconnects Slack", async () => {
  const guesser = slackUser();
  for (let i = 0; i < 5; i++) assert.match(await say(guesser, "connect AAAAA-AAAAA-AAAAA"), /isn't right/);
  assert.match(await say(guesser, "connect AAAAA-AAAAA-AAAAA"), /Too many tries/);
  const p = await signUp("personal", "Rosa Slack"), user = await linked(p);
  const recovery = (await p.send("/api/recovery", { action: "own", password: "correct horse battery" })).json().code;
  assert.equal((await p.send("/api/reset", { email: p.email, code: recovery, password: "another good password" })).status, 200);
  assert.match(await say(user, "anything"), /Connect Slack/);
});

test("company access rules hold in Slack, and employees can ask their admin", async () => {
  const admin = await signUp("company", "Slack Admin"), ravi = await signUp("employee", "Slack Ravi");
  assert.equal((await ravi.send("/api/connections", { action: "slack-code" })).status, 400, "nothing to connect before joining");
  assert.equal((await admin.act("create", { name: "Slack Co" })).status, 200);
  const join = (await admin.send("/people")).text.match(/[A-Z2-9]{5}-[A-Z2-9]{5}/)[0];
  assert.equal((await ravi.act("join", { code: join })).status, 200);
  assert.equal((await admin.act("approve", { id: idOf((await admin.send("/people")).text, "approve") })).status, 200);
  const member = (await admin.send("/people")).text.match(/as=([0-9a-f-]{36})"/)[1];
  await add(admin, "salary.pdf", [{ page: 1, heading: "", text: "Everyone's wombat salary." }], ["Salary"]);
  await add(admin, "mine.pdf", [{ page: 1, heading: "", text: "Ravi's own wombat letter." }], [], { audience: "named_people", people: [member] });
  const user = await linked(ravi), boss = await linked(admin);
  const seen = await say(user, "wombat");
  assert.match(seen, /mine\.pdf/);
  assert.doesNotMatch(seen, /salary/i);
  assert.match(await say(boss, "wombat"), /salary\.pdf/);
  assert.match(await say(user, "ask How do I claim travel?"), /^Sent/);
  assert.match((await admin.send("/questions")).text, /How do I claim travel\?/);
  assert.match(await say(boss, "ask Hello?"), /Only employees/);
  assert.equal((await admin.act("remove", { id: member })).status, 200);
  assert.match(await say(user, "wombat"), /Connect Slack/, "removal disconnects Slack");
});

test("ChatGPT can ask to connect, and nothing that only looks like it can", async () => {
  const maya = await signUp("personal", "Maya Chat");
  const CHATGPT = "https://chatgpt.com/oauth/client.json", BACK = "https://chatgpt.com/connector_platform_oauth_redirect";
  const { path, verifier } = start({ client_id: CHATGPT, redirect_uri: BACK });
  const asked = await go(maya, path), page = new URL(asked.to, base);
  assert.equal(page.pathname, "/connect", asked.to);
  assert.match((await maya.send(page.pathname + page.search)).text.replaceAll("<!-- -->", ""), /Let ChatGPT read your documents/);
  const done = await maya.send("/api/auth/oauth2/consent", { accept: true, oauth_query: page.search.slice(1) });
  assert.equal(done.status, 200, done.text);
  const back = new URL(done.json().url);
  assert.equal(back.origin + back.pathname, BACK);
  assert.equal(back.searchParams.get("iss"), `${base}/api/auth`, "ChatGPT needs this to use its fixed details");
  assert.match((await maya.send("/connections")).text, /aria-label="ChatGPT"[\s\S]*?✓ Connected/);
  // ChatGPT signs its token requests, so a stolen code is no use to anyone else.
  const stolen = await form("/api/auth/oauth2/token", { grant_type: "authorization_code", code: back.searchParams.get("code"), redirect_uri: BACK, client_id: CHATGPT, code_verifier: verifier, resource });
  assert.ok(stolen.status === 400 || stolen.status === 401, String(stolen.status));
  assert.equal((await maya.send("/api/connections", { clientId: CHATGPT })).status, 200);
  for (const [client_id, redirect_uri] of [["https://chatgpt.com/oauth/other/client.json", BACK], ["https://chatgpt.com/share/client.json", BACK], ["https://chatgpt.com.evil.example/oauth/client.json", BACK], [CHATGPT, "https://chatgpt.com/other"], ["https://chatgpt.com/oauth/jwks.json", BACK]]) {
    assert.doesNotMatch((await go(maya, start({ client_id, redirect_uri }).path)).to ?? "", /code=|\/connect\?.*sig=/, client_id);
  }
});

test("the Connections page shows what is and isn't connected", async () => {
  const p = await signUp("personal", "Connie");
  assert.doesNotMatch((await p.send("/connections")).text, /✓ Connected/);
  assert.match((await p.send("/documents")).text, /Connect an app/);
  const { access_token: token } = await connect(p);
  await use(token, "list_documents");
  const page = (await p.send("/connections")).text;
  assert.match(page, /aria-label="Claude"[\s\S]*?✓ Connected[\s\S]*?Last used[\s\S]*?aria-label="ChatGPT"[\s\S]*?Not connected/);
  assert.match((await p.send("/documents")).text.replaceAll("<!-- -->", ""), /Claude is connected/);
});

test("without short answers, Slack shows the closest line and not a whole page", async () => {
  const maya = await signUp("personal", "Maya Lines"), user = await linked(maya);
  await add(maya, "Handbook.pdf", [{ page: 1, heading: "", text: `${"Filler sentence about nothing. ".repeat(20)}Parking costs 40 a month. ${"More filler here. ".repeat(20)}` }]);
  const found = await say(user, "how much does parking cost?");
  assert.match(found, /&gt; Parking costs 40 a month\./);
  assert.ok(found.length < 500, found);
  assert.match(found, /Want a short written answer/);
  assert.doesNotMatch(found, /Heard/, "no AI until it is turned on");
});

test("short answers are written only from what the person may open", async () => {
  const admin = await signUp("company", "Answer Admin"), ravi = await signUp("employee", "Answer Ravi");
  assert.equal((await admin.act("create", { name: "Answer Co" })).status, 200);
  const join = (await admin.send("/people")).text.match(/[A-Z2-9]{5}-[A-Z2-9]{5}/)[0];
  assert.equal((await ravi.act("join", { code: join })).status, 200);
  assert.equal((await admin.act("approve", { id: idOf((await admin.send("/people")).text, "approve") })).status, 200);
  const member = (await admin.send("/people")).text.match(/as=([0-9a-f-]{36})"/)[1];
  await add(admin, "salary.pdf", [{ page: 1, heading: "", text: "The wombat salary is secret-figure." }], ["Salary"]);
  await add(admin, "mine.pdf", [{ page: 2, heading: "", text: "Ravi's own wombat letter." }], [], { audience: "named_people", people: [member] });
  const user = await linked(ravi), boss = await linked(admin);
  assert.equal((await ravi.send("/api/connections", { action: "answers-on" })).status, 400, "only an admin decides");
  assert.doesNotMatch(await say(user, "wombat"), /Heard|Want a short/);
  assert.equal((await admin.send("/api/connections", { action: "answers-on" })).status, 200);
  const answer = await say(user, "what about the wombat?");
  assert.match(answer, /^Heard &lt;b&gt; Document 1: mine\.pdf \[page 2\] Ravi's own wombat letter\. Question: what about the wombat\?/);
  assert.match(answer, /_From mine\.pdf\. Written by AI/);
  assert.doesNotMatch(answer, /salary|secret-figure/i, "restricted text never reaches the AI");
  assert.match(await say(user, "something else entirely"), /mine\.pdf/, "with few documents, all the visible ones are offered");
  assert.doesNotMatch(await say(user, "salary"), /salary\.pdf|secret-figure/);
  assert.match(await say(boss, "wombat"), /secret-figure/);
  assert.doesNotMatch(await say(user, "find wombat"), /Heard/, "find always shows the document's own lines");
  assert.match((await admin.send("/activity")).text, /Got a short answer, written by AI/);
  assert.equal((await admin.send("/api/connections", { action: "answers-off" })).status, 200);
  assert.doesNotMatch(await say(user, "wombat"), /Heard/);
});

test("Slack still helps when the AI finds nothing, is used up, or is slow", async () => {
  const maya = await signUp("personal", "Maya Answers"), user = await linked(maya);
  await add(maya, "Resume.pdf", [{ page: 1, heading: "", text: "Backend engineer since 2022." }]);
  assert.equal((await maya.send("/api/connections", { action: "answers-on" })).status, 200);
  assert.match((await maya.send("/connections")).text, /Turn off short answers/);
  const nothing = await say(user, "unknowable engineer");
  assert.match(nothing, /couldn't find an answer[\s\S]*Backend engineer since 2022/);
  assert.match(await say(user, "broken engineer"), /aren't available right now[\s\S]*Backend engineer/);
  // A slow answer goes to the address Slack gives, and never to any other address.
  const got = [], hook = http.createServer(async (q, r) => { got.push(JSON.parse((await q.toArray()).join(""))); r.end("ok"); });
  await new Promise((done) => hook.listen(0, "127.0.0.1", done));
  const { port } = hook.address();
  try {
    assert.match(await say(user, "slowly engineer", TEAM, { response_url: `http://127.0.0.1:${port}/commands/x` }), /^Reading your documents/);
    for (let i = 0; i < 40 && !got.length; i++) await new Promise((done) => setTimeout(done, 100));
    assert.match(got[0].text, /^Heard[\s\S]*Backend engineer/);
    assert.equal(got[0].response_type, "ephemeral");
    assert.match(await say(user, "slowly engineer", TEAM, { response_url: `http://localhost:${port}/commands/x` }), /^Heard/);
    assert.equal(got.length, 1);
  } finally { hook.close(); }
  // Four used so far, counting the refused ones. The 21st is turned down.
  for (let i = 0; i < 16; i++) assert.match(await say(user, "engineer"), /^Heard/);
  assert.match(await say(user, "engineer"), /today's 20 short answers[\s\S]*Backend engineer/);
});
