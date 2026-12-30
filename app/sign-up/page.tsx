import { redirect } from "next/navigation";
import Welcome from "@/components/Welcome";
import { signedQuery } from "@/lib/signed-query";
import { currentPerson } from "@/lib/workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create account | Mitra" };

export default async function Page({ searchParams }: { searchParams: Promise<{ type?: string } & Record<string, string | string[]>> }) {
  const params = await searchParams;
  const query = signedQuery(params);
  if (await currentPerson()) redirect(query ? `/connect?${query}` : "/documents");
  return <Welcome mode="sign-up" type={params.type} query={query} />;
}
