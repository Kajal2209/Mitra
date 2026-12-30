import { redirect } from "next/navigation";
import QuestionForm from "@/components/QuestionForm";
import Shell from "@/components/Shell";
import { viewerOf } from "@/lib/access";
import { MAX_QUESTION, MAX_REPLY, type Question, questionsFor } from "@/lib/questions";
import { currentPerson, isAdmin, membershipOf } from "@/lib/workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Questions | Mitra" };
const day = (when: string) => new Date(when).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default async function Questions() {
  const person = await currentPerson();
  if (!person) redirect("/sign-in");
  const membership = person.accountType === "personal" ? null : await membershipOf(person);
  if (!membership) redirect("/documents");
  const admin = isAdmin(membership), all = await questionsFor(await viewerOf(person));
  const waiting = all.filter((q) => q.status === "open"), answered = all.filter((q) => q.status === "answered");
  const item = (q: Question) => (
    <li key={q.id}>
      <small>{admin ? `${q.name} (${q.email}), ${day(q.createdAt)}` : `Asked ${day(q.createdAt)}`}</small>
      <p className="said">{q.question}</p>
      {q.reply !== null && <blockquote className="said"><small>{admin ? "Reply" : "Your admin replied"}</small>{q.reply}</blockquote>}
      {admin && q.status === "open" && <details className="manage"><summary>Reply to {q.name}</summary><QuestionForm send={{ action: "reply", id: q.id }} label="Your reply" hint={`Only ${q.name} and admins see it. You can't change it after sending.`} max={MAX_REPLY} button="Send reply" /></details>}
    </li>
  );
  return (
    <Shell person={person} place={admin ? `Admin, ${membership.workspace}` : membership.workspace} admin={admin} here="/questions">
      <h1>Questions</h1>
      <p>{admin ? "Employees can send you a question when their documents don't answer it, here or from an app they connected." : `Ask the ${membership.workspace} admin when your documents don't have the answer. Only you and the admins see it.`}</p>
      {!admin && <QuestionForm send={{ action: "ask" }} label="Your question" max={MAX_QUESTION} button="Send question" />}
      <h2>Waiting for a reply</h2>
      {waiting.length ? <ul className="docs">{waiting.map(item)}</ul> : <p className="empty">No questions are waiting.</p>}
      {answered.length > 0 && <><h2>Answered</h2><ul className="docs">{answered.map(item)}</ul></>}
    </Shell>
  );
}
