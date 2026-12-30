import { env } from "cloudflare:workers";
import { currentPerson, type Person, Refused } from "./workspace";

const reply = (status: number, message: string) => Response.json({ message }, { status });

/** Turns the result of some work, or a refusal, into a response. Anyone may ask, but only from Mitra's own pages. */
export async function respond(request: Request, work: () => Promise<unknown>) {
  if (request.method !== "GET" && request.headers.get("origin") !== env.BETTER_AUTH_URL) return reply(403, "This request came from another site.");
  try {
    const result = await work();
    return result instanceof Response ? result : Response.json(result ?? { ok: true });
  } catch (error) {
    if (error instanceof Refused) return reply(400, error.message);
    console.error(error);
    return reply(500, "Something went wrong on our side. Try again.");
  }
}

/** The same, for someone who is signed in. */
export const answer = (request: Request, work: (person: Person) => Promise<unknown>) =>
  respond(request, async () => {
    const person = await currentPerson(request.headers);
    return person ? work(person) : reply(401, "Sign in first.");
  });

export const body = async (request: Request) => ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
