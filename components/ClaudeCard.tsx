"use client";
import { useState } from "react";
import ActionForm from "./ActionForm";
import type { Connection } from "@/lib/claude";

export type Read = { id: string; title: string; at: string };
const day = (when: string) => new Date(when).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default function ClaudeCard({ address, connected, read }: { address: string; connected: Connection[]; read: Read[] }) {
  const [copied, setCopied] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied("Copied");
    } catch {
      setCopied("Select the address and copy it");
    }
  }
  const steps = (
    <ol>
      <li>Copy Mitra&apos;s address.<code>{address}</code><button type="button" onClick={copy}>{copied || "Copy address"}</button></li>
      <li>In Claude, open <a href="https://claude.ai/customize/connectors" target="_blank" rel="noreferrer">Connectors</a>, then choose Add and Add custom connector.</li>
      <li>Paste the address and choose Add. Claude brings you back here to approve.</li>
    </ol>
  );
  const history = read.length > 0 && <details className="manage"><summary>What Claude has read</summary><ul>{read.map((d) => <li key={d.id}>{d.title}<small>{day(d.at)}</small></li>)}</ul><small>The 10 most recent documents, including ones found by searching.</small></details>;
  if (!connected.length) return <div className="soon"><b>Ask Claude about these</b>{steps}<small>Claude&apos;s free plan allows one custom connector.</small>{history}</div>;
  return (
    <div className="soon">
      {connected.map((c) => (
        <div key={c.clientId}>
          <b>{c.name} is connected</b>
          <p>Since {day(c.createdAt)}. {c.used ? `Last used ${day(c.used)}.` : "Not used yet. Ask it something about your documents."}</p>
          <ActionForm path="/api/connections" send={{ clientId: c.clientId }} button="Disconnect" ask={`${c.name} will lose access straight away.`} />
        </div>
      ))}
      {history}
      <details className="manage"><summary>Connect another Claude app</summary>{steps}</details>
    </div>
  );
}
