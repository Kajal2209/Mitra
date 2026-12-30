"use client";
import { useState } from "react";
import { post } from "@/lib/post";
import CopyText from "./CopyText";

export default function SlackCode() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function make() {
    setBusy(true);
    setError("");
    const result = await post("/api/connections", { action: "slack-code" });
    setBusy(false);
    if (result.error) return setError(result.error);
    setCode(result.data.code);
  }
  if (code) return <div role="status"><CopyText text={`/mitra connect ${code}`} button="Copy command" /><p>Paste this in any Slack chat within 10 minutes and press Enter. Don&apos;t share it: whoever uses it can read your documents from their Slack. Reload this page afterwards.</p></div>;
  return <><button type="button" className="go" onClick={make} disabled={busy}>{busy ? "One moment…" : "Make a Slack code"}</button>{error && <p className="error" role="alert">{error}</p>}</>;
}
