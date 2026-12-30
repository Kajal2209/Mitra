import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import ActionForm from "@/components/ActionForm";
import CopyText from "@/components/CopyText";
import Shell from "@/components/Shell";
import SlackCode from "@/components/SlackCode";
import { viewerOf } from "@/lib/access";
import { answersOn } from "@/lib/answers";
import { APPS } from "@/lib/apps";
import { mcpAddress } from "@/lib/auth-options";
import { type Connection, connections, readByApps } from "@/lib/claude";
import { slackLink, slackReady } from "@/lib/slack";
import { currentPerson, isAdmin, membershipOf } from "@/lib/workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connections | Mitra" };
const day = (when: string) => new Date(when).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function App({ name, about, links, steps }: { name: string; about: string; links: { send: Record<string, string>; since: string; used: string | null }[]; steps: ReactNode }) {
  return (
    <section className="app" aria-label={name}>
      <div className="heading"><h2>{name}</h2><span className={links.length ? "state on" : "state"}>{links.length ? "✓ Connected" : "Not connected"}</span></div>
      <p>{about}</p>
      {links.map((l) => (
        <div key={l.since} className="link"><span>Connected {day(l.since)}. {l.used ? `Last used ${day(l.used)}.` : "Not used yet."}</span><ActionForm path="/api/connections" send={l.send} button={`Disconnect ${name}`} ask={`${name} will lose access straight away.`} /></div>
      ))}
      {links.length ? <details className="manage"><summary>How to connect again</summary>{steps}</details> : steps}
    </section>
  );
}

export default async function Connections() {
  const person = await currentPerson();
  if (!person) redirect("/sign-in");
  const membership = person.accountType === "personal" ? null : await membershipOf(person), admin = isAdmin(membership);
  if (person.accountType !== "personal" && !membership) redirect("/documents");
  const viewer = await viewerOf(person), address = mcpAddress(env.BETTER_AUTH_URL), ready = slackReady();
  const [apps, read, slack, written] = await Promise.all([connections(viewer), readByApps(viewer), slackLink(person), answersOn(viewer)]);
  const links = (via: Connection["via"]) => apps.filter((a) => a.via === via).map((a) => ({ send: { clientId: a.clientId }, since: a.createdAt, used: a.used }));
  return (
    <Shell person={person} place={!membership ? "Personal library" : admin ? `Admin, ${membership.workspace}` : membership.workspace} admin={admin} here="/connections">
      <h1>Connections</h1>
      <p>Ask about your documents from the apps you already use. Each one sees only what you can open here, and none of them can change your documents. What an app reads is then also held by that app.{membership && !admin && " Your admin can see which documents your apps read."}</p>
      <App name="Claude" about="Ask in your own Claude, and get answers that name the document they came from." links={links("claude")} steps={
        <ol>
          <li>Copy Mitra&apos;s address.<CopyText text={address} button="Copy address" /></li>
          <li>In Claude, open <a href="https://claude.ai/customize/connectors" target="_blank" rel="noreferrer">Connectors</a>, then choose Add and Add custom connector.</li>
          <li>Paste the address and choose Add. Claude brings you back here to approve. The free plan allows one custom connector.</li>
        </ol>} />
      <App name="ChatGPT" about="The same, in OpenAI's ChatGPT on the web. OpenAI offers this on its Business, Enterprise and Edu plans." links={links("chatgpt")} steps={
        <ol>
          <li>Copy Mitra&apos;s address.<CopyText text={address} button="Copy address" /></li>
          <li>In ChatGPT, open <a href="https://chatgpt.com/plugins" target="_blank" rel="noreferrer">Plugins</a>, choose the plus button, then Add custom MCP server.</li>
          <li>Paste the address, choose OAuth, and create it. ChatGPT brings you back here to approve.</li>
        </ol>} />
      <App name="Slack" about="Type /mitra and a question in Slack to look in your documents. Only you see the answer." links={slack ? [{ send: { action: "slack-off" }, since: slack.createdAt, used: slack.used }] : []} steps={
        ready ? <><p>This works in a Slack workspace that has the Mitra app.</p><SlackCode /></> : <p className="empty">Slack isn&apos;t switched on yet.</p>} />
      <section className="app" aria-label="Short answers in Slack">
        <div className="heading"><h2>Short answers in Slack</h2><span className={written ? "state on" : "state"}>{written ? "✓ On" : "Off"}</span></div>
        <p>{written ? "Slack gives a short written answer and names the document." : "Slack shows the closest lines from your documents. With this on, it gives a short written answer instead."}</p>
        <p>An AI model run by Cloudflare, where Mitra is hosted, writes the answers. It gets your question and text from documents {membership ? "the person asking" : "you"} can open. Cloudflare says it doesn&apos;t keep that text or train on it. AI can be wrong, so check anything important. Each person gets 20 answers a day.</p>
        {!membership || admin ? <ActionForm path="/api/connections" send={{ action: written ? "answers-off" : "answers-on" }} button={written ? "Turn off short answers" : "Turn on short answers"} main={!written} /> : <p><small>Your admin decides whether this is on.</small></p>}
      </section>
      <h2>What your apps have read</h2>
      {read.length ? <ul className="list">{read.map((d) => <li key={d.id + d.via}><span><b>{d.title}</b><small>{day(d.at)}</small></span><span className="role">{APPS[d.via]}</span></li>)}</ul> : <p className="empty">Nothing yet.</p>}
      {read.length > 0 && <p><small>The 10 most recent, including documents found by searching.</small></p>}
    </Shell>
  );
}
