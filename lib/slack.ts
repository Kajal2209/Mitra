import { env, waitUntil } from "cloudflare:workers";
import { seen, sql, viewerOf, VISIBLE } from "./access";
import { type Answer, answersOn, keywords, shortAnswer } from "./answers";
import { type Caller, findPassages, open } from "./claude";
import { askAdmin } from "./questions";
import { fingerprint, slow } from "./recovery";
import { isAdmin, membershipOf, newCode, type Person, Refused } from "./workspace";

// The /mitra command in Slack. It answers with lines from the person's own documents, or with a
// short written answer where those are turned on (lib/answers.ts). Slack shows every answer only to the person who typed the command.
const secret = () => (env as { SLACK_SIGNING_SECRET?: string }).SLACK_SIGNING_SECRET ?? "";
export const slackReady = () => secret() !== "";
const TEN_MINUTES = 600_000, FIVE_MINUTES = 300;

/** True only for a request Slack signed in the last five minutes. */
export async function fromSlack(headers: Headers, raw: string) {
  const time = headers.get("x-slack-request-timestamp") ?? "", signature = headers.get("x-slack-signature") ?? "";
  if (!slackReady() || !/^\d{1,12}$/.test(time) || !/^v0=[0-9a-f]{64}$/.test(signature)) return false;
  if (Math.abs(Date.now() / 1000 - Number(time)) > FIVE_MINUTES) return false;
  const encode = (text: string) => new TextEncoder().encode(text);
  const key = await crypto.subtle.importKey("raw", encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", key, Uint8Array.from(signature.slice(3).match(/../g)!, (h) => parseInt(h, 16)), encode(`v0:${time}:${raw}`));
}

/** A code the person types in Slack. Starting from Mitra means a link sent by someone else can't connect their Slack. */
export async function makeSlackCode(person: Person) {
  if (!slackReady()) throw new Refused("Slack isn't switched on yet.");
  await viewerOf(person);
  const code = newCode(3);
  await sql("insert or replace into slack_code (userId, hash, expiresAt) values (?, ?, ?)", person.id, await fingerprint(code), new Date(Date.now() + TEN_MINUTES).toISOString()).run();
  return { code };
}

export const slackLink = (person: Person) =>
  sql("select createdAt, (select max(createdAt) from activity where userId = ?1 and via = 'slack') as used from slack_link where userId = ?1", person.id).first<{ createdAt: string; used: string | null }>();

export async function disconnectSlack(person: Person) {
  const gone = await sql("delete from slack_link where userId = ?", person.id).run();
  if (!gone.meta.changes) throw new Refused("Slack isn't connected.");
}

async function connect(team: string, user: string, code: string) {
  await slow(`slack|${team}|${user}`, 5);
  const hash = await fingerprint(code), now = new Date().toISOString();
  const found = "from slack_code where hash = ?1 and expiresAt > ?2";
  // Replaces an earlier link on either side, then uses up the code.
  const [, linked] = await env.DB.batch([
    sql(`delete from slack_link where userId = (select userId ${found}) or (teamId = ?3 and slackUserId = ?4 and exists (select 1 ${found}))`, hash, now, team, user),
    sql(`insert into slack_link (teamId, slackUserId, userId, createdAt) select ?3, ?4, userId, ?2 ${found}`, hash, now, team, user),
    sql("delete from slack_code where hash = ?", hash),
  ]);
  if (!linked.meta.changes) throw new Refused("That code isn't right, or it's more than 10 minutes old. Make a new one on Mitra's Connections page.");
  return "Connected. Try `/mitra` followed by a question about one of your documents.";
}

/** Slack reads these three characters as formatting, links or mentions. */
const safe = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const short = (text: string, most: number) => (text.length > most ? `${text.slice(0, most).trimEnd()}…` : text);
const HELP = "*What you can type*\n`/mitra how much leave do I get?` looks for the answer in your documents\n`/mitra find dental cover` shows the lines with those words\n`/mitra list` shows your newest documents\n`/mitra ask How do I claim travel?` sends a question to your workspace admin\n`/mitra disconnect` disconnects Slack from Mitra\nOnly you see the answers.";

/** The one or two sentences of a passage that hold most of the words. */
function closest(text: string, words: string[]) {
  const pieces = text.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
  const score = pieces.map((x) => words.filter((w) => new RegExp(`(?<![\\p{L}\\p{N}])${w}`, "iu").test(x)).length);
  const best = score.indexOf(Math.max(...score)), next = pieces[best + 1];
  return short(next && pieces[best].length + next.length < 240 ? `${pieces[best]}\n${next}` : (pieces[best] ?? ""), 300);
}

const WHY: Record<Exclude<Answer, object>, string> = {
  nothing: "I couldn't find an answer to that in your documents.",
  limit: "You've had today's 20 short answers. More from 00:00 UTC.",
  unavailable: "Short answers aren't available right now.",
};

async function search(caller: Caller, words: string, exact: boolean) {
  const question = words.slice(0, 300), terms = keywords(question);
  const { passages, named } = await findPassages(caller, exact ? question : terms, "", 8);
  const viewer = await viewerOf(caller), written = !exact && (await answersOn(viewer));
  const lines: string[] = [];
  if (written) {
    const answer = await shortAnswer(viewer, caller, question, passages);
    if (typeof answer === "object") return `${safe(answer.text)}\n\n_From ${answer.sources.map(safe).join(", ")}. Written by AI, so check anything important._`;
    lines.push(WHY[answer]);
  }
  if (!passages.length && !named.length) return lines[0] ?? "Nothing in your documents matches. Try fewer or different words.";
  if (written) lines.push("*The closest lines*");
  for (const p of passages.slice(0, 3)) lines.push(`*${safe(p.title)}*${p.page ? `, page ${p.page}` : ""}\n${safe(closest(p.text, terms.split(" "))).replace(/^/gm, "&gt; ")}`);
  if (named.length) lines.push(`*Documents with a matching name, note or tag*\n${named.slice(0, 5).map((d) => `• ${safe(d.title)}`).join("\n")}`);
  if (!written && !exact && (caller.accountType === "personal" || isAdmin(await membershipOf(caller)))) lines.push(`_Want a short written answer instead? Turn it on at ${env.BETTER_AUTH_URL}/connections_`);
  return lines.join("\n\n");
}

async function list(caller: Caller) {
  const { viewer } = await open(caller, "listed");
  const { results } = await seen(`select d.title from document d where ${VISIBLE} order by d.createdAt desc limit 21`, viewer).all<{ title: string }>();
  if (!results.length) return "There are no documents you can open yet.";
  return `*Your newest documents*\n${results.slice(0, 20).map((d) => `• ${safe(d.title)}`).join("\n")}${results.length > 20 ? `\nSee the rest at ${env.BETTER_AUTH_URL}/documents` : ""}`;
}

const later = <T>(ms: number, value: T) => new Promise<T>((done) => setTimeout(() => done(value), ms));
/** Slack waits three seconds. A slower answer is sent on afterwards, to an address only Slack gives. */
export async function answerInTime(form: URLSearchParams) {
  const answer = slackCommand(form), address = form.get("response_url") ?? "";
  if (!address.startsWith((env as { SLACK_HOOKS?: string }).SLACK_HOOKS ?? "https://hooks.slack.com/")) return answer;
  const early = await Promise.race([answer, later(1800, null)]);
  if (early !== null) return early;
  waitUntil(answer.then(async (text) => {
    const sent = await fetch(address, { method: "POST", redirect: "manual", headers: { "content-type": "application/json" }, body: JSON.stringify({ response_type: "ephemeral", replace_original: true, text }) });
    if (!sent.ok) console.error("Slack didn't take a late answer:", sent.status);
  }));
  return "Reading your documents…";
}

/** Answers one /mitra command. */
export async function slackCommand(form: URLSearchParams) {
  const team = form.get("team_id") ?? "", user = form.get("user_id") ?? "";
  const typed = (form.get("text") ?? "").trim(), [first = ""] = typed.split(/\s+/), rest = typed.slice(first.length).trim(), word = first.toLowerCase();
  try {
    if (!team || !user) throw new Refused("Slack didn't say who you are. Try again.");
    if (word === "connect" && rest) return await connect(team, user, rest);
    const person = await sql("select u.id, u.name, u.email, u.accountType from slack_link s join user u on u.id = s.userId where s.teamId = ? and s.slackUserId = ?", team, user).first<Person>();
    if (!person) return `Connect Slack to your Mitra account first. Open ${env.BETTER_AUTH_URL}/connections, make a Slack code, then type \`/mitra connect\` and the code here.`;
    const caller: Caller = { ...person, via: "slack" };
    if (!typed || word === "help" || word === "connect") return HELP;
    if (typed.toLowerCase() === "list") return await list(caller);
    if (typed.toLowerCase() === "disconnect") return await disconnectSlack(person).then(() => "Disconnected. Slack can no longer open your documents.");
    if (word === "ask") {
      await open(caller, "questions");
      await askAdmin(person, rest, "slack");
      return "Sent. Your admin will reply on Mitra's Questions page.";
    }
    const exact = (word === "search" || word === "find") && rest !== "";
    return await search(caller, exact ? rest : typed, exact);
  } catch (error) {
    if (error instanceof Refused) return safe(error.message);
    console.error(error);
    return "Something went wrong in Mitra. Try again.";
  }
}
