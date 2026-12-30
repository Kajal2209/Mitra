import { answer, body } from "@/lib/api";
import { disconnect } from "@/lib/claude";

export const POST = (request: Request) => answer(request, async (person) => disconnect(person, (await body(request)).clientId));
