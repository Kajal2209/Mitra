import { redirect } from "next/navigation";
import Shell from "@/components/Shell";
import { APPS } from "@/lib/apps";
import { activityPage, type Event } from "@/lib/questions";
import { currentPerson, isAdmin, membershipOf } from "@/lib/workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity | Mitra" };
const time = (when: string) => `${new Date(when).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;

function what({ action, title }: Event) {
  const document = title ?? "a document that was later deleted";
  switch (action) {
    case "uploaded": return `Added ${document}`;
    case "opened": return `Opened ${document}`;
    case "quoted": return `Read parts of ${document}`;
    case "read": return title ? `Read ${title}` : "Asked for a document that isn't available";
    case "searched": return "Searched documents";
    case "answered": return "Got a short answer, written by AI";
    case "answers-on": return "Turned on short answers in Slack";
    case "answers-off": return "Turned off short answers in Slack";
    case "listed": return "Listed documents";
    case "asked": return "Sent a question to the admin";
    case "replied": return "Replied to a question";
    case "reset-code": return "Made a password reset code for an employee";
    case "reset": return "Set a new password with a code";
    default: return "Used Mitra";
  }
}

export default async function Activity({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const person = await currentPerson();
  if (!person) redirect("/sign-in");
  const personal = person.accountType === "personal", membership = personal ? null : await membershipOf(person);
  if (!personal && !isAdmin(membership)) redirect("/documents");
  const from = Number((await searchParams).before), before = Number.isSafeInteger(from) && from > 0 ? from : 0;
  const { events, older } = await activityPage(person, before);
  return (
    <Shell person={person} place={membership ? `Admin, ${membership.workspace}` : "Personal library"} admin={!personal} here="/activity">
      <h1>Activity</h1>
      <p>{personal ? "What you and your connected apps have opened." : "Who opened which documents, on Mitra or through a connected app."} Search words aren&apos;t kept.</p>
      {!events.length && <p className="empty">{before ? "Nothing older." : "Nothing yet."}</p>}
      <ul className="list">{events.map((e) => (
        <li key={e.id}><span><b>{what(e)}</b><small>{e.name ?? "A deleted account"}, {time(e.createdAt)}</small></span><span className="role">{APPS[e.via]}</span></li>
      ))}</ul>
      <p className="inline">{before > 0 && <a href="/activity">Newest</a>}{older && <a href={`/activity?before=${older}`}>Older</a>}</p>
    </Shell>
  );
}
