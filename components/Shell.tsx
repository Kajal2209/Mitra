import type { ReactNode } from "react";
import ActionForm from "./ActionForm";
import type { Person } from "@/lib/workspace";

export default function Shell({ person, place, admin = false, here, children }: { person: Person; place: string; admin?: boolean; here: string; children: ReactNode }) {
  const links = [["/documents", "Documents"], ...(admin ? [["/people", "People"], ["/access", "Access"]] : []), ...(admin || person.accountType === "employee" ? [["/questions", "Questions"]] : []), ...(admin || person.accountType === "personal" ? [["/activity", "Activity"]] : []), ["/connections", "Connections"]];
  return (
    <div className="shell">
      <aside>
        <a className="brand" href="/documents">Mitra</a>
        <nav aria-label="Main">{links.map(([href, label]) => <a key={href} href={href} aria-current={href === here ? "page" : undefined}>{label}</a>)}</nav>
        <div className="who"><b>{person.name}</b><small>{place}</small><a href="/account" aria-current={here === "/account" ? "page" : undefined}>Account</a><ActionForm path="/api/auth/sign-out" button="Sign out" then="/sign-in" /></div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
