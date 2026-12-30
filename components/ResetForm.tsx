"use client";
import { useState } from "react";
import { post } from "@/lib/post";

export default function ResetForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { email, code, password } = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError("");
    const result = await post("/api/reset", { email, code, password });
    if (result.error) {
      setError(result.error);
      return setBusy(false);
    }
    const entered = await post("/api/auth/sign-in/email", { email, password });
    location.assign(entered.error ? "/sign-in" : "/account");
  }
  return (
    <form onSubmit={submit} method="post">
      <h1>Set a new password</h1>
      <p>Use the recovery code you saved. If you&apos;re an employee, your admin can also make you a reset code.</p>
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <label>Code<input name="code" required autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} /></label>
      <label>New password<input name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} /><small>At least 10 characters.</small></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="go" disabled={busy}>{busy ? "One moment…" : "Set new password"}</button>
      <p className="hint">This signs out every device and disconnects your apps, such as Claude, so you&apos;ll need to connect them again. Mitra can&apos;t open an account without a code.</p>
      <p><a href="/sign-in">Back to sign in</a></p>
    </form>
  );
}
