import { env } from "cloudflare:workers";
import { requireMcpAuth } from "@better-auth/mcp";
import { getAuth } from "@/lib/auth";
import { mcpAddress, READ } from "@/lib/auth-options";
import { connectedPerson, mcpHandler } from "@/lib/claude";

const resource = mcpAddress(env.BETTER_AUTH_URL);

// The address people add to Claude. A valid token isn't enough: tokens last an hour,
// so each request also checks that the person hasn't disconnected.
export const POST = async (request: Request) => requireMcpAuth(await getAuth(), async (request, claims) => {
  const person = await connectedPerson(claims.sub, claims.azp);
  if (!person) {
    const metadata = `${env.BETTER_AUTH_URL}/.well-known/oauth-protected-resource/mcp`;
    return Response.json({ jsonrpc: "2.0", error: { code: -32000, message: "This connection was removed. Connect Mitra again." }, id: null },
      { status: 401, headers: { "WWW-Authenticate": `Bearer error="invalid_token", resource_metadata="${metadata}", scope="${READ}"` } });
  }
  return mcpHandler.fetch(request, { authInfo: { token: "", clientId: String(claims.azp), scopes: [READ], extra: { person } } });
}, { resource, requiredScopes: [READ] })(request);
