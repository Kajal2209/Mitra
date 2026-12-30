import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import Library from "@/components/Library";
import Shell from "@/components/Shell";
import { employees, viewAs, viewerOf } from "@/lib/access";
import { mcpAddress } from "@/lib/auth-options";
import { connections, readByClaude } from "@/lib/claude";
import { dashboard } from "@/lib/documents";
import { questionsFor } from "@/lib/questions";
import { hasCode } from "@/lib/recovery";
import { currentPerson, isAdmin, latestRequest, membershipOf, peoplePage } from "@/lib/workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documents | Mitra" };

type Search = { tag?: string; q?: string; as?: string };

export default async function Documents({ searchParams }: { searchParams: Promise<Search> }) {
  const person = await currentPerson();
  if (!person) redirect("/sign-in");
  const { tag, q, as } = await searchParams;
  const membership = person.accountType === "personal" ? null : await membershipOf(person);

  if (person.accountType === "personal" || membership) {
    const viewer = await viewerOf(person), admin = isAdmin(membership), address = mcpAddress(env.BETTER_AUTH_URL);
    if (as) {
      const view = admin ? await viewAs(viewer, as).catch(() => null) : null;
      if (!view) redirect("/documents");
      return (
        <Shell person={person} place={`Admin, ${viewer.workspace}`} admin here="">
          <p className="empty preview">This is what {view.employee.name} sees, on Mitra and through Claude. Their private labels aren&apos;t shown. <a href="/access">Back to Access</a></p>
          <Library kind="preview" title={`${viewer.workspace} documents`} {...await dashboard(view.viewer, { tag, q })} as={as} tag={tag} q={q} address={address} connected={[]} read={[]} />
        </Shell>
      );
    }
    const [library, connected, read, people, team, questions, saved] = await Promise.all([dashboard(viewer, { tag, q }), connections(viewer), readByClaude(viewer), admin ? employees(viewer) : undefined, admin ? peoplePage(person) : undefined, admin ? questionsFor(viewer, 1) : [], hasCode(person)]);
    return (
      <Shell person={person} place={!membership ? "Personal library" : admin ? `Admin, ${membership.workspace}` : membership.workspace} admin={admin} here="/documents">
        <Library kind={!membership ? "personal" : admin ? "admin" : "employee"} title={membership ? `${membership.workspace} documents` : "My documents"} {...library} address={address} saved={saved} connected={connected} read={read} people={people} team={team} question={questions.find((x) => x.status === "open")} tag={tag} q={q} />
      </Shell>
    );
  }
  if (person.accountType === "company") {
    return <Shell person={person} place="Company" here="/documents"><h1>Name your workspace</h1><ActionForm send={{ action: "create" }} field={{ name: "name", label: "Company name" }} button="Create workspace" main /></Shell>;
  }
  const request = await latestRequest(person);
  if (request?.status === "waiting") {
    return <Shell person={person} place="Waiting to join" here="/documents"><h1>Waiting for {request.workspace}</h1><p>The admin needs to approve you before you can see any documents. Reload this page to check.</p></Shell>;
  }
  return (
    <Shell person={person} place="No workspace" here="/documents">
      <h1>Join your workspace</h1>
      {request?.status === "declined" && <p>{request.workspace} declined your last request. Check with your admin before asking again.</p>}
      {request?.status === "approved" && <p>You no longer have access to {request.workspace}.</p>}
      <ActionForm send={{ action: "join" }} field={{ name: "code", label: "Workspace code" }} button="Ask to join" main />
    </Shell>
  );
}
