"use client";
import { useState } from "react";
import { post } from "@/lib/post";

/** Writes a question, or an admin's reply to one. */
export default function QuestionForm({ send, label, hint, max, button }: { send: { action: "ask" } | { action: "reply"; id: string }; label: string; hint?: string; max: number; button: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = new FormData(event.currentTarget).get("text");
    setBusy(true);
    const result = await post("/api/questions", { ...send, text });
    if (!result.error) return location.reload();
    setError(result.error);
    setBusy(false);
  }
  return (
    <form className="write" onSubmit={submit} method="post">
      <label>{label}{hint && <small>{hint}</small>}<textarea name="text" required maxLength={max} rows={3} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="go" disabled={busy}>{busy ? "One moment…" : button}</button>
    </form>
  );
}
