"use client";
import { useState } from "react";
import { post } from "@/lib/post";

/** Sends the person's choice, then returns them to the app. */
export default function Approve({ query, name }: { query: string; name: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function choose(accept: boolean) {
    setBusy(true);
    setError("");
    const { error: problem, data } = await post("/api/auth/oauth2/consent", { accept, oauth_query: query });
    if (!problem && data?.url) return location.assign(data.url);
    setError(`That didn't work. Go back to ${name} and connect Mitra again.`);
    setBusy(false);
  }
  return (
    <>
      <div className="inline"><button className="go" type="button" disabled={busy} onClick={() => choose(true)}>{busy ? "One moment…" : `Allow ${name}`}</button><button type="button" disabled={busy} onClick={() => choose(false)}>Don&apos;t allow</button></div>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
