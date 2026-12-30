"use client";
import { useState } from "react";
import { post } from "@/lib/post";

type Props = { path?: string; send?: Record<string, string>; button: string; main?: boolean; ask?: string; field?: { name: string; label: string; value?: string }; then?: string };

/** One button, with an optional text field, that sends one action and reloads the page. */
export default function ActionForm({ path = "/api/workspace", send = {}, button, main, ask, field, then }: Props) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ask && !sure) return setSure(true);
    const typed = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    const result = await post(path, { ...send, ...typed });
    if (!result.error) return then ? location.assign(then) : location.reload();
    setError(result.error);
    setBusy(false);
  }
  return (
    <form onSubmit={submit} method="post" className={field ? "" : "inline"}>
      {field && <label>{field.label}<input name={field.name} defaultValue={field.value} required maxLength={80} autoComplete="off" /></label>}
      {sure && <span>{ask}</span>}
      <button className={main ? "go" : ""} disabled={busy}>{sure ? `Yes, ${button.toLowerCase()}` : button}</button>
      {sure && <button type="button" onClick={() => setSure(false)}>Cancel</button>}
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
