import { answer } from "@/lib/api";
import { readPart, savePart } from "@/lib/documents";

type Context = { params: Promise<{ id: string; part: string }> };

// Parts travel as hex text: the database converts it, which keeps the work here tiny.
export const PUT = (request: Request, { params }: Context) =>
  answer(request, async (person) => {
    const { id, part } = await params;
    await savePart(person, id, Number(part), await request.text());
  });

export const GET = (request: Request, { params }: Context) =>
  answer(request, async (person) => {
    const { id, part } = await params;
    return new Response(await readPart(person, id, Number(part)), { headers: { "content-type": "text/plain", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
  });
