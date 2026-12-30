import { answer, body } from "@/lib/api";
import { deleteDocument, editDocument, finishUpload, labelDocument } from "@/lib/documents";
import { Refused } from "@/lib/workspace";

type Context = { params: Promise<{ id: string }> };

export function POST(request: Request, { params }: Context) {
  return answer(request, async (person) => {
    const { id } = await params, input = await body(request);
    if (input.action === "finish") return finishUpload(person, id);
    if (input.action === "edit") return editDocument(person, id, input);
    if (input.action === "label") return labelDocument(person, id, input);
    if (input.action === "delete") return deleteDocument(person, id);
    throw new Refused("Unknown action.");
  });
}
