import { APIError } from "better-auth/api";
import type { BetterAuthOptions } from "better-auth";
import { cimd } from "@better-auth/cimd";
import { mcp } from "@better-auth/mcp";
import { jwt } from "better-auth/plugins/jwt";
import { organization } from "better-auth/plugins/organization";

export const ACCOUNT_TYPES = ["personal", "company", "employee"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** What Claude may ask for. Reading is the only permission there is. */
export const READ = "documents:read";
export const mcpAddress = (site: string) => `${site}/mcp`;

// Claude says who it is with a web address that Mitra reads. Only Anthropic's own
// addresses are read, so no other app can ask people to connect.
const isClaude = (address: string) => ["https://claude.ai", "https://claude.com"].includes(new URL(address).origin);
async function readClaudeDetails(input: RequestInfo | URL, init?: RequestInit) {
  const request = new Request(input, init);
  if (!isClaude(request.url)) throw new TypeError("Only Claude can connect.");
  return fetch(request, { redirect: "manual" });
}

// Everything about sign-in except the database and secrets, so that
// scripts/build-auth-migration.ts can work out the tables without Cloudflare.
export const authOptions = (site: string) => ({
  emailAndPassword: { enabled: true, minPasswordLength: 10 },
  user: {
    additionalFields: {
      accountType: { type: "string", required: true, input: true },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          if (!ACCOUNT_TYPES.includes(user.accountType as AccountType)) {
            throw new APIError("BAD_REQUEST", { message: "Choose personal, company or employee." });
          }
        },
      },
      update: {
        // The account type decides what someone may do, so it is fixed at sign-up.
        before: async (changes) => {
          if ("accountType" in changes) {
            throw new APIError("FORBIDDEN", { message: "The account type can't be changed." });
          }
        },
      },
    },
  },
  // Kept in the database because each Cloudflare server has its own memory.
  rateLimit: { enabled: true, storage: "database" },
  advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
  onAPIError: { errorURL: `${site}/connect` },
  plugins: [
    organization({ allowUserToCreateOrganization: false }),
    jwt({ disableSettingJwtHeader: true }),
    mcp({
      loginPage: "/sign-in",
      consentPage: "/connect",
      resource: mcpAddress(site),
      scopes: [READ, "offline_access"],
      // Everyone's Claude calls from the same few addresses, so they share this limit.
      rateLimit: { token: { window: 60, max: 600 } },
    }),
    cimd({ fetchClientMetadataResource: readClaudeDetails, metadataProfile: "mcp-2026-07-28", isMetadataDocumentUrlAllowed: isClaude }),
  ],
}) satisfies BetterAuthOptions;
