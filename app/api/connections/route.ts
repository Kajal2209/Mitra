import { answer, body } from "@/lib/api";
import { setAnswers } from "@/lib/answers";
import { disconnect } from "@/lib/claude";
import { disconnectSlack, makeSlackCode } from "@/lib/slack";

export const POST = (request: Request) =>
  answer(request, async (person) => {
    const { action, clientId } = await body(request);
    if (action === "slack-code") return makeSlackCode(person);
    if (action === "slack-off") return disconnectSlack(person);
    if (action === "answers-on" || action === "answers-off") return setAnswers(person, action === "answers-on");
    return disconnect(person, clientId);
  });
