"use client";
import { useState } from "react";
import { tagKey } from "@/lib/limits";

/** Tick existing tags or type a new one. */
export default function TagPicker({ all, chosen, change, legend = "Tags" }: { legend?: string; all: string[]; chosen: string[]; change: (tags: string[]) => void }) {
  const [typed, setTyped] = useState("");
  const has = (name: string) => chosen.some((c) => tagKey(c) === tagKey(name));
  const list = [...all, ...chosen.filter((c) => !all.some((a) => tagKey(a) === tagKey(c)))];
  function add() {
    const name = typed.replace(/\s+/g, " ").trim();
    if (name && !has(name)) change([...chosen, all.find((a) => tagKey(a) === tagKey(name)) ?? name]);
    setTyped("");
  }
  return (
    <fieldset className="picker">
      <legend>{legend}</legend>
      {list.map((name) => <button key={name} type="button" aria-pressed={has(name)} onClick={() => change(has(name) ? chosen.filter((c) => tagKey(c) !== tagKey(name)) : [...chosen, name])}>{has(name) && "✓ "}{name}</button>)}
      <span><input aria-label="New tag" placeholder="New tag" maxLength={40} value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} /><button type="button" onClick={add}>Add</button></span>
    </fieldset>
  );
}
