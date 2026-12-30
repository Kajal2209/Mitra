import { body, respond } from "@/lib/api";
import { resetPassword } from "@/lib/recovery";

export const POST = (request: Request) => respond(request, async () => resetPassword(await body(request), request.headers.get("cf-connecting-ip") ?? ""));
