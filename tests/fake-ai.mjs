// Stands in for Cloudflare's AI in the tests, so they cost nothing and always get the same reply.
import { WorkerEntrypoint } from "cloudflare:workers";

export class FakeAI extends WorkerEntrypoint {
  async run(model, { messages }) {
    const sent = messages.at(-1).content, question = sent.split("Question: ").at(-1);
    if (question.includes("broken")) throw new Error("4006: you have used up your daily free allocation");
    if (question.includes("slowly")) await new Promise((done) => setTimeout(done, 2500));
    const content = question.includes("unknowable") ? "NOT_FOUND" : `Heard <b> ${sent.replace(/\s+/g, " ")}\nSOURCES: 1`;
    return { choices: [{ message: { content } }] };
  }
}
export default { fetch: () => new Response(null, { status: 404 }) };
