import { env } from "cloudflare:workers";
import { betterAuth } from "better-auth";
import { authOptions } from "./auth-options";

const create = () =>
  betterAuth({
    ...authOptions(env.BETTER_AUTH_URL),
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
  });

let ready: ReturnType<typeof create> | undefined;

/**
 * Better Auth, once it has finished starting. It must not be created while this file loads:
 * Cloudflare drops unfinished work when a request ends, so a first request that is refused
 * or abandoned would leave a start-up that never finishes, and every later request would fail.
 * Until one is ready, each request starts its own.
 */
export async function getAuth() {
  if (ready) return ready;
  const auth = create();
  await auth.$context;
  return (ready ??= auth);
}
