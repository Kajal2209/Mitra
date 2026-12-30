import { redirect } from "next/navigation";
import MakeCode from "@/components/MakeCode";
import Shell from "@/components/Shell";
import { hasCode } from "@/lib/recovery";
import { currentPerson, isAdmin, membershipOf } from "@/lib/workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Account | Mitra" };

export default async function Account() {
  const person = await currentPerson();
  if (!person) redirect("/sign-in");
  const membership = person.accountType === "personal" ? null : await membershipOf(person), admin = isAdmin(membership), saved = await hasCode(person);
  return (
    <Shell person={person} place={!membership ? (person.accountType === "personal" ? "Personal library" : "No workspace") : admin ? `Admin, ${membership.workspace}` : membership.workspace} admin={admin} here="/account">
      <h1>Account</h1>
      <p>{person.name}, {person.email}</p>
      <h2>Recovery code</h2>
      <p>If you forget your password, this code lets you set a new one. {membership && !admin ? "Your admin can also make you a reset code." : "Without it, nobody can get you back in."}</p>
      <MakeCode replaces={saved} />
    </Shell>
  );
}
