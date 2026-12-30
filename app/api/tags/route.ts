import { answer, body } from "@/lib/api";
import { changeAccess } from "@/lib/access";
import { changeTag } from "@/lib/documents";

export const POST = (request: Request) => answer(request, async (person) => {
  const input = await body(request);
  return input.action === "access" || input.action === "allow" ? changeAccess(person, input) : changeTag(person, input);
});
