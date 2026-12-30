import { getAuth } from "@/lib/auth";

// Better Auth describes here how Claude should sign people in.
export const GET = async (request: Request) => (await getAuth()).handler(request);
