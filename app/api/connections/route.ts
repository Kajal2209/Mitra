import { answer, body } from "@/lib/api";
import { disconnect } from "@/lib/claude";
import { disconnectSlack, makeSlackCode } from "@/lib/slack";

export const POST = (request: Request) =>
  answer(request, async (person) => {
    const { action, clientId } = await body(request);
    if (action === "slack-code") return makeSlackCode(person);
    if (action === "slack-off") return disconnectSlack(person);
    return disconnect(person, clientId);
  });
