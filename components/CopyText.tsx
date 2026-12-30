"use client";
import { useState } from "react";

export default function CopyText({ text, button }: { text: string; button: string }) {
  const [said, setSaid] = useState("");
  const copy = () => navigator.clipboard.writeText(text).then(() => setSaid("Copied"), () => setSaid("Select the text and copy it"));
  return <><code>{text}</code><button type="button" onClick={copy}>{said || button}</button></>;
}
