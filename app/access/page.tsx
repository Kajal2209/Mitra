import { redirect } from "next/navigation";
import AccessGrid from "@/components/AccessGrid";
import ActionForm from "@/components/ActionForm";
import Shell from "@/components/Shell";
import { accessPage, viewerOf } from "@/lib/access";
import { currentPerson, isAdmin, membershipOf } from "@/lib/workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Access | Mitra" };

export default async function Access() {
  const person = await currentPerson();
  if (!person) redirect("/sign-in");
  const membership = await membershipOf(person);
  if (!isAdmin(membership)) redirect("/documents");
  return (
    <Shell person={person} place={`Admin, ${membership.workspace}`} admin here="/access">
      <h1>Access</h1>
      <p>A document with one restricted tag opens for people who have that tag. With two, they need both. A document with no tags is for admins only.</p>
      <p>Access covers whole documents. If one file lists everyone&apos;s salary, upload a separate file for each person instead.</p>
      <AccessGrid {...await accessPage(await viewerOf(person))} />
      <details className="manage"><summary>New tag</summary><ActionForm path="/api/tags" send={{ action: "create" }} field={{ name: "name", label: "Any name you like" }} button="Add tag" /></details>
    </Shell>
  );
}
