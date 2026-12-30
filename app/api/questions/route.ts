import { answer, body } from "@/lib/api";
import { askAdmin, replyTo } from "@/lib/questions";
import { Refused } from "@/lib/workspace";

export const POST = (request: Request) =>
  answer(request, async (person) => {
    const { action, id, text } = await body(request);
    if (action === "ask") return askAdmin(person, text, "website");
    if (action === "reply") return replyTo(person, id, text);
    throw new Refused("Unknown action.");
  });
