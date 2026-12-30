import { env } from "cloudflare:workers";
import { betterAuth } from "better-auth";
import { authOptions } from "./auth-options";

export const auth = betterAuth({
  ...authOptions(env.BETTER_AUTH_URL),
  database: env.DB,
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
});
