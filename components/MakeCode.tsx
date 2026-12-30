"use client";
import { useState } from "react";
import { post } from "@/lib/post";

/** Makes a one-time code and shows it once: the person's own, or one for the employee given. */
export default function MakeCode({ employee, replaces }: { employee?: { id: string; name: string }; replaces?: boolean }) {
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (employee && !sure) return setSure(true);
    const password = new FormData(event.currentTarget).get("password");
    setBusy(true);
    setError("");
    const result = await post("/api/recovery", employee ? { action: "employee", id: employee.id } : { action: "own", password });
    setBusy(false);
    if (result.error) return setError(result.error);
    setCode(result.data.code);
  }
  if (code) return (
    <div className="empty once" role="status">
      <b>{employee ? `Reset code for ${employee.name}` : "Your recovery code"}</b>
      <code>{code}</code>
      <p>{employee ? `Give it to ${employee.name} yourself. Anyone who has it can sign in as them. It works once, within an hour, on the "Forgot your password?" page.` : "Save it somewhere safe that isn't this computer. Mitra won't show it again, and it works once."}</p>
      <button type="button" onClick={() => navigator.clipboard.writeText(code).then(() => setCopied(true), () => setError("Couldn't copy it. Select the code and copy it yourself."))}>{copied ? "Copied" : "Copy code"}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
  return (
    <form onSubmit={submit} method="post" className={employee ? "inline" : ""}>
      {!employee && <p>{replaces ? "You have a recovery code. Making a new one stops the old one working." : "You don't have one yet."}</p>}
      {!employee && <label>Your password<input name="password" type="password" autoComplete="current-password" required maxLength={128} /></label>}
      {sure && <span>This lets them set a new password.</span>}
      <button className={employee ? "" : "go"} disabled={busy}>{busy ? "One moment…" : employee ? (sure ? "Yes, make a code" : "Reset password") : replaces ? "Replace recovery code" : "Make recovery code"}</button>
      {sure && <button type="button" onClick={() => setSure(false)}>Cancel</button>}
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
