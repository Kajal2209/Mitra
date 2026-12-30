import { getAuth } from "@/lib/auth";

// Better Auth also answers other addresses, such as inviting people to a workspace
// without Mitra's approval step. Only the ones Mitra uses are reachable.
const OPEN = new Set(
  ["/sign-up/email", "/sign-in/email", "/sign-out", "/get-session", "/jwks", "/oauth2/authorize", "/oauth2/consent", "/oauth2/token", "/oauth2/revoke"].map((path) => `/api/auth${path}`),
);

async function handler(request: Request) {
  const url = new URL(request.url);
  if (!OPEN.has(url.pathname)) return new Response("Not found", { status: 404 });
  if (url.pathname.endsWith("/oauth2/authorize")) {
    // Always ask, even if this person approved before, so a link can't connect anyone silently.
    if (request.method !== "GET") return new Response("Not allowed", { status: 405 });
    url.searchParams.set("prompt", "consent");
    return (await getAuth()).handler(new Request(url, request));
  }
  return (await getAuth()).handler(request);
}

export { handler as GET, handler as POST };
