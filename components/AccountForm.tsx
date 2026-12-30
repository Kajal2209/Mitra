"use client";
import { useState } from "react";
import { post } from "@/lib/post";

const KINDS = {
  personal: { label: "Personal", hint: "A private library only you can open.", create: "Create account" },
  company: { label: "Company", hint: "A workspace for your team. You decide who sees what.", create: "Create workspace" },
  employee: { label: "Employee", hint: "Join the workspace your company already has.", create: "Ask to join" },
} as const;
type Kind = keyof typeof KINDS;

export default function AccountForm({ mode, type, next = "/documents" }: { mode: "sign-in" | "sign-up"; type?: string; next?: string }) {
  const [kind, setKind] = useState<Kind>(type === "company" || type === "employee" ? type : "personal");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const creating = mode === "sign-up";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError("");
    const { email, password } = form;
    const result = await post(`/api/auth/${mode}/email`, creating ? { name: form.name, email, password, accountType: kind } : { email, password });
    if (result.error) {
      setError(result.error);
      return setBusy(false);
    }
    const actual = result.data.user.accountType as Kind;
    if (!creating && actual !== kind) {
      await post("/api/auth/sign-out", {});
      setKind(actual);
      setError(`This is ${actual === "employee" ? "an" : "a"} ${actual} account. We've switched the choice for you, so sign in again.`);
      return setBusy(false);
    }
    // If this part fails, the home page asks for the name or code again.
    if (creating && kind === "company") await post("/api/workspace", { action: "create", name: form.company });
    if (creating && kind === "employee") await post("/api/workspace", { action: "join", code: form.code });
    location.assign(next);
  }

  return (
    <form onSubmit={submit} method="post">
      <h1>{creating ? "Create your account" : "Welcome back"}</h1>
      <fieldset className="kinds">
        <legend>Account type</legend>
        {(Object.keys(KINDS) as Kind[]).map((k) => (
          <label key={k} className={k}>
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
            <span>{KINDS[k].label}</span>
          </label>
        ))}
      </fieldset>
      <p className="hint">{creating ? KINDS[kind].hint : "Choose the type of account you have."}</p>
      {creating && <label>Your name<input name="name" autoComplete="name" required maxLength={80} /></label>}
      {creating && kind === "company" && <label>Company name<input name="company" autoComplete="organization" required maxLength={80} /></label>}
      {creating && kind === "employee" && <label>Workspace code<input name="code" required autoComplete="off" /><small>Your company admin has this.</small></label>}
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <label>Password<input name="password" type="password" autoComplete={creating ? "new-password" : "current-password"} required minLength={creating ? 10 : undefined} maxLength={128} />{creating && <small>At least 10 characters.</small>}</label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="go" disabled={busy}>{busy ? "One moment…" : creating ? KINDS[kind].create : "Sign in"}</button>
      {!creating && <p><a href="/forgot">Forgot your password?</a></p>}
    </form>
  );
}
