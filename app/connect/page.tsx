import { env } from "cloudflare:workers";
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { redirect } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import Approve from "@/components/Approve";
import Welcome from "@/components/Welcome";
import { getAuth } from "@/lib/auth";
import { currentPerson, isAdmin, membershipOf } from "@/lib/workspace";
import { signedQuery } from "@/lib/signed-query";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connect Claude | Mitra" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const query = signedQuery(await searchParams);
  if (!query || !(await verifyOAuthQueryParams(query, (await (await getAuth()).$context).secret))) {
    return <Welcome><h1>This link doesn&apos;t work</h1><p>It may have expired. Go back to Claude and connect Mitra again. If it keeps happening, remove Mitra from Claude&apos;s connectors and add it once more.</p><p><a href="/documents">Go to your documents</a></p></Welcome>;
  }
  const person = await currentPerson();
  if (!person) redirect(`/sign-in?${query}`);
  const asked = new URLSearchParams(query);
  const app = await env.DB.prepare("select name from oauthClient where clientId = ?").bind(asked.get("client_id")).first<{ name: string }>();
  const name = app?.name ?? "Claude";
  const again = <ActionForm path="/api/auth/sign-out" button="Use another account" then={`/sign-in?${query}`} />;
  const membership = person.accountType === "personal" ? null : await membershipOf(person);
  if (person.accountType !== "personal" && !membership) {
    return <Welcome><h1>You&apos;re not in a workspace yet</h1><p>{name} can connect once you are. You&apos;re signed in as {person.email}.</p><p><a href="/documents">Go to Mitra</a></p>{again}</Welcome>;
  }
  const which = !membership ? "every document" : isAdmin(membership) ? `every document in ${membership.workspace}, because you're an admin` : `the ${membership.workspace} documents you can open, and nothing else`;
  return (
    <Welcome>
      <h1>Let {name} read {membership ? "these" : "your"} documents?</h1>
      <p>You&apos;re signed in to Mitra as <b>{person.email}</b>.</p>
      <div className="may">
        <div><h2>{name} can</h2><ul><li>See tags, and documents&apos; names and notes</li><li>Search and read the text in {which}</li>{membership && !isAdmin(membership) && <li>Send a question to your admin, after you say yes</li>}</ul></div>
        <div><h2>{name} can&apos;t</h2><ul><li>Add, change, delete or share documents</li><li>See your password</li></ul></div>
      </div>
      <p>What {name} reads becomes part of that Claude conversation. Only continue if you just started this from your own Claude. {membership && !isAdmin(membership) && `Your admin can see which documents ${name} reads. `}You can disconnect at any time in Mitra.</p>
      <Approve query={query} name={name} />
      {again}
    </Welcome>
  );
}
