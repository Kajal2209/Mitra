import { auth } from "@/lib/auth";

// Better Auth describes here how Claude should sign people in.
export const GET = (request: Request) => auth.handler(request);
