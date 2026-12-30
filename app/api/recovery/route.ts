import { answer, body } from "@/lib/api";
import { makeCode, makeEmployeeCode } from "@/lib/recovery";

export const POST = (request: Request) =>
  answer(request, async (person) => {
    const { action, id, password } = await body(request);
    return action === "employee" ? makeEmployeeCode(person, id) : makeCode(person, password);
  });
