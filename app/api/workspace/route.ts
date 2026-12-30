import { answer, body } from "@/lib/api";
import { askToJoin, createWorkspace, decideRequest, Refused, removeMember, replaceCode } from "@/lib/workspace";

export function POST(request: Request) {
  return answer(request, async (person) => {
    const { action, name, code, id } = await body(request);
    switch (action) {
      case "create": return createWorkspace(person, name);
      case "join": return askToJoin(person, code);
      case "approve": return decideRequest(person, id, true);
      case "decline": return decideRequest(person, id, false);
      case "remove": return removeMember(person, id);
      case "new-code": return replaceCode(person);
      default: throw new Refused("Unknown action.");
    }
  });
}
