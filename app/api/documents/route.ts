import { answer, body } from "@/lib/api";
import { startUpload } from "@/lib/documents";

export const POST = (request: Request) => answer(request, async (person) => startUpload(person, await body(request)));
