import { redirect } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import MakeCode from "@/components/MakeCode";
import Shell from "@/components/Shell";
import { currentPerson, isAdmin, membershipOf, peoplePage } from "@/lib/workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "People | Mitra" };

export default async function People() {
  const person = await currentPerson();
  if (!person) redirect("/sign-in");
  if (!isAdmin(await membershipOf(person))) redirect("/documents");
  const { workspace, code, waiting, members } = await peoplePage(person);
  return (
    <Shell person={person} place={`Admin, ${workspace}`} admin here="/people">
      <h1>People</h1>
      <section className="code">
        <div><small>Workspace code</small><b>{code}</b><p>Share it with your team. They see nothing until you approve them.</p></div>
        <ActionForm send={{ action: "new-code" }} button="Replace code" ask="The old code will stop working." />
      </section>
      <h2>Waiting to join</h2>
      {waiting.length === 0 && <p className="empty">No one is waiting.</p>}
      {waiting.length > 0 && <p>Mitra doesn't check that an email address belongs to the person using it. If you're not sure who someone is, ask them before you approve.</p>}
      <ul className="list">{waiting.map((r) => (
        <li key={r.id}><span><b>{r.name}</b><small>{r.email}</small></span><ActionForm send={{ action: "approve", id: r.id }} button="Approve" main /><ActionForm send={{ action: "decline", id: r.id }} button="Decline" /></li>
      ))}</ul>
      <h2>In the workspace</h2>
      <ul className="list">{members.map((m) => (
        <li key={m.id}><span><b>{m.name}</b><small>{m.email}</small></span><span className="role">{m.role === "member" ? "Employee" : "Admin"}</span>{m.role === "member" && <a href={`/documents?as=${m.id}`}>See as {m.name}</a>}{m.role === "member" && <MakeCode employee={{ id: m.id, name: m.name }} />}{m.role === "member" && <ActionForm send={{ action: "remove", id: m.id }} button="Remove" ask="They lose access straight away." />}</li>
      ))}</ul>
    </Shell>
  );
}
