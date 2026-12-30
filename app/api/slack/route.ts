import { fromSlack, slackCommand } from "@/lib/slack";

/** Slack sends each /mitra command here. Its signature is the only proof of who is asking. */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 20_000 || !(await fromSlack(request.headers, raw))) return new Response("Not allowed", { status: 401 });
  const form = new URLSearchParams(raw);
  if (form.get("ssl_check")) return new Response(null, { status: 200 });
  return Response.json({ response_type: "ephemeral", text: await slackCommand(form) });
}
