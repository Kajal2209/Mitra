import ActionForm from "./ActionForm";
import ClaudeCard, { type Read } from "./ClaudeCard";
import DocumentRow from "./DocumentRow";
import Upload from "./Upload";
import type { Employee } from "@/lib/access";
import type { Connection } from "@/lib/claude";
import type { Question } from "@/lib/questions";
import type { peoplePage } from "@/lib/workspace";
import type { Doc, Tag } from "@/lib/documents";
import { MAX_LIBRARY, size, TAG_COLOURS } from "@/lib/limits";

type Team = Awaited<ReturnType<typeof peoplePage>>;
/** `kind`: a personal library, a workspace as its admin or an employee sees it, or an admin looking as an employee. */
type Props = { kind: "personal" | "admin" | "employee" | "preview"; title: string; people?: Employee[]; team?: Team; question?: Question; as?: string; shown: Doc[]; tags: Tag[]; total: number; used: number; address: string; saved?: boolean; connected: Connection[]; read: Read[]; tag?: string; q?: string };

export default function Library({ kind, title, people, team, question, as, shown, tags, total, used, address, saved = true, connected, read, tag, q }: Props) {
  const open = tags.find((t) => t.id === tag);
  const manage = kind === "personal" || kind === "admin", link = as ? `&as=${as}` : "", all = as ? `/documents?as=${as}` : "/documents";
  const line = (t: Tag) => {
    if (kind === "admin") return t.access === "open" ? "Open to everyone" : t.people ? `${t.people} ${t.people === 1 ? "person" : "people"}` : "Only admins";
    return `${t.documents} ${t.documents === 1 ? "document" : "documents"}${t.mine ? ", your label" : ""}`;
  };
  return (
    <>
      <div className="top">
        <h1>{title}</h1>
        <form action="/documents" role="search">{as && <input type="hidden" name="as" value={as} />}<input type="search" name="q" defaultValue={q} aria-label="Search your documents" placeholder="Search names, tags and text inside" /><button>Search</button></form>
      </div>
      {tags.length > 0 && (
        <nav className="folders" aria-label="Tags">
          {tags.map((t) => (
            <a key={t.id} href={t.id === tag ? all : `/documents?tag=${t.id}${link}`} aria-current={t.id === tag ? "true" : undefined} style={{ "--c": TAG_COLOURS[t.colour] } as React.CSSProperties}>
              <b>{t.name}</b><span>{line(t)}</span>
            </a>
          ))}
        </nav>
      )}
      <div className="columns">
        <section>
          <div className="heading">
            <h2>{q ? `Results for "${q}"` : open ? open.name : "Recently added"}</h2>
            {(q || open) && <a href={all}>Show all</a>}
          </div>
          {open && !q && (manage || (kind === "employee" && open.mine === 1)) && (
            <details className="manage"><summary>Rename or delete this tag</summary>
              <ActionForm path="/api/tags" send={{ action: "rename", id: open.id }} field={{ name: "name", label: "Tag name", value: open.name }} button="Rename" />
              <ActionForm path="/api/tags" send={{ action: "delete", id: open.id }} button="Delete tag" ask={kind === "employee" ? "The documents stay where they are." : "Its documents stay in your library."} then="/documents" />
            </details>
          )}
          {shown.length > 0 && <ul className="docs">{shown.map((d) => <DocumentRow key={d.id} doc={d} tags={tags} mode={manage ? "edit" : kind === "employee" ? "label" : "view"} people={people} link={link} />)}</ul>}
          {shown.length === 0 && <p className="empty">{q ? "Nothing matches. Try fewer or different words." : open ? manage ? "No documents have this tag yet. Drop files here to add them to it." : "No documents have this label yet." : manage ? "No documents yet. Add your first file to get started." : "Nothing here yet. Documents your admin shares with you will appear here."}</p>}
        </section>
        <div className="aside">
          {team && team.waiting.length > 0 && <div className="soon"><b>Waiting to join</b>{team.waiting.map((w) => <div key={w.id} className="waits"><span>{w.name}<small>{w.email}</small></span><div className="inline"><ActionForm send={{ action: "approve", id: w.id }} button="Approve" main /><ActionForm send={{ action: "decline", id: w.id }} button="Decline" /></div></div>)}</div>}
          {question && <div className="soon"><b>Question for you</b><p className="said">{question.question}</p><small>{question.name} asked.</small><p><a href="/questions">Reply</a></p></div>}
          {!saved && <div className="soon"><b>Save a recovery code</b><p>It&apos;s the way back in if you forget your password. <a href="/account">Make one</a></p></div>}
          {manage && <Upload tags={tags} start={open ? [open.name] : []} people={people} />}
          {manage && <><details className="manage"><summary>New tag</summary><ActionForm path="/api/tags" send={{ action: "create" }} field={{ name: "name", label: "Any name you like" }} button="Add tag" /></details>
          <div className="space"><b>{size(used)} of {size(MAX_LIBRARY)} used</b><progress max={MAX_LIBRARY} value={used} aria-label="Space used" /><small>{total} {total === 1 ? "document" : "documents"}</small></div></>}
          {team && <div className="space"><b>Workspace code</b><p className="join">{team.code}</p><small>New people need your approval.</small></div>}
          {kind !== "preview" && <ClaudeCard address={address} connected={connected} read={read} />}
        </div>
      </div>
    </>
  );
}
