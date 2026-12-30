import type { ReactNode } from "react";
import AccountForm from "./AccountForm";

/** The two-part page around signing in. Given children, it shows those instead of the form. */
export default function Welcome({ mode, type, query, children }: { mode?: "sign-in" | "sign-up"; type?: string; query?: string; children?: ReactNode }) {
  const more = query ? `?${query}` : "";
  return (
    <div className="welcome">
      <section>
        <a className="brand" href="/">Mitra</a>
        <div><p className="promise">Your documents, answered in your own Claude</p><p>Only you, and the people you choose, can open them.</p></div>
        <div className="stack" aria-hidden="true"><i /><i /><i /></div>
      </section>
      <main>
        {children}
        {mode && <><nav className="switch" aria-label="Account">
          <a href={`/sign-up${more}`} aria-current={mode === "sign-up" ? "page" : undefined}>Create account</a>
          <a href={`/sign-in${more}`} aria-current={mode === "sign-in" ? "page" : undefined}>Sign in</a>
        </nav>
        {query && <p className="empty note">Sign in or create a personal account to connect your app.</p>}
        <AccountForm mode={mode} type={type} next={query ? `/connect?${query}` : undefined} /></>}
      </main>
    </div>
  );
}
