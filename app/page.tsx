import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Dusk, Hillside } from "@/components/Scenery";
import SmoothScroll from "@/components/SmoothScroll";
import { currentPerson } from "@/lib/workspace";
import "./landing.css";

export const dynamic = "force-dynamic";

const access = [
  ["#ffc2a8", "Handbook", "Open to everyone", false],
  ["#f6b3cd", "Technical", "Can see", true],
  ["#a9e3dd", "Sales", "No access", false],
  ["#ffe08a", "Salary", "No access", false],
  ["#c9c3f5", "Ravi's payslip", "Only Ravi and admins", true],
] as const;
const tags = [["#a9e3dd", "Health"], ["#ffe08a", "Tax"], ["#f6b3cd", "Home"], ["#c9c3f5", "Grandma's recipes"], ["#ffc2a8", "Car"]];

export default async function Landing() {
  // Most visitors have no cookie, so they skip the sign-in check.
  if ((await headers()).get("cookie")?.includes("session_token") && (await currentPerson())) redirect("/documents");
  return (
    <div className="land">
      <SmoothScroll />
      <nav aria-label="Main">
        <a className="mark" href="#top"><svg viewBox="0 0 32 26" aria-hidden="true"><path fill="#ffc2a8" d="M0 26V4Q0 0 4 0H11Q14 0 15 3T19 6H28Q32 6 32 10V26Z" /><path fill="#ffe08a" d="M0 14Q0 11 3 11H29Q32 11 32 14V22Q32 26 28 26H4Q0 26 0 22Z" /></svg>Mitra</a>
        <a href="#how">How it works</a>
        <a href="#teams">For companies</a>
        <a href="#privacy">Privacy</a>
        <a href="/sign-in">Sign in</a>
        <a className="begin" href="/sign-up">Create account</a>
      </nav>
      <header id="top">
        <Dusk />
        <div className="wrap">
          <div className="hero">
            <div className="pitch">
              <h1>Ask your documents anything, in your own Claude</h1>
              <p>Keep your files in Mitra and sort them with tags. Then ask Claude, and get answers that show which document they came from.</p>
              <a className="cta peach" href="/sign-up">Create a free account</a>
              <p className="early">This is an early version, so keep your own copy of important files.</p>
            </div>
            <div className="drawer" role="img" aria-label="A health insurance policy in a folder drawer. One sentence is highlighted, and Claude uses it to answer a question about dental check-ups.">
              <div className="sheet"><b>Health insurance policy</b><small>Section 4. Dental care</small><p><mark>Routine check-ups are covered twice a year.</mark> Other treatment needs approval before the appointment.</p></div>
              <div className="file one"><span>Health</span><i /></div>
              <div className="file two"><span>Tax</span><i /></div>
              <div className="file three"><span>Home</span><div><p className="answer"><small>You, in Claude: Are dental check-ups covered?</small><b>Yes, twice a year.</b>From Health insurance policy, section 4</p></div></div>
            </div>
          </div>
        </div>
      </header>
      <main>
        <section className="scene" aria-label="From a sentence in your file to an answer">
          <div className="stage">
            <div className="paper" aria-hidden="true">
              <div><b>Health insurance policy</b><small>Section 4. Dental care</small><p>This section explains which dental treatment the policy pays for, and what you need to do before you book.</p></div>
              <div><p>Other treatment needs approval before the appointment. Send the dentist&apos;s estimate with your request, and keep the receipt.</p><p>Emergency treatment abroad is covered in section 7.</p></div>
            </div>
            <div className="glow" aria-hidden="true" />
            <p className="line">Routine check-ups are covered twice a year.</p>
            <div className="found"><p>So when you ask Claude about dental check-ups, it says</p><b>Yes, twice a year.</b><p>and tells you it came from section 4 of your health insurance policy.</p></div>
          </div>
        </section>
        <section id="how"><div className="wrap">
          <h2>Set it up once, then just ask</h2>
          <ol className="steps">
            <li><div className="pic files" aria-hidden="true"><span>Rent agreement.pdf</span><span>Blood test.jpg</span><span>Warranty.docx</span></div><h3>1. Add your files</h3><p>PDFs, Word files, text and images. Mitra reads the words inside them, including text in photos and scans.</p></li>
            <li><div className="pic tags" aria-hidden="true">{tags.map(([color, name]) => <span key={name} style={{ background: color }}>{name}</span>)}</div><h3>2. Tag them your way</h3><p>Make any tag you like. Each one becomes a folder on your dashboard, and a file can sit in several.</p></li>
            <li><div className="pic allow" aria-hidden="true"><p><b>Claude wants to read your Mitra documents.</b> It can't change or delete them.</p><div><span>Allow</span><span>Cancel</span></div></div><h3>3. Connect Claude</h3><p>Add Mitra to the Claude account you already have, and approve it. You can disconnect at any time.</p></li>
          </ol>
        </div></section>
        <section id="teams"><div className="wrap split">
          <div>
            <h2>At work, everyone sees only what they should</h2>
            <p>Create a workspace, share its code, and approve each person who asks to join. Then choose who can open Sales, Technical or Salary.</p>
            <p>The same limits apply in Claude. If Ravi asks about the salary bands, Claude can't find them, and offers to send the question to you.</p>
            <a className="cta" href="/sign-up?type=company">Create a workspace</a>
          </div>
          <div className="card"><h3>What Ravi can open</h3><ul>{access.map(([color, name, state, yes]) => <li key={name}><i style={{ background: color }} /><b>{name}</b><span className={yes ? "yes" : ""}>{state}</span></li>)}</ul></div>
        </div></section>
        <section id="privacy"><div className="wrap">
          <h2>Private, and plain about the limits</h2>
          <div className="split top">
            <div><h3>What Mitra does</h3><ul><li>Keeps your files private. There are no public links.</li><li>Checks who you are every time you, or your Claude, open something.</li><li>Runs no AI on your documents, unless you or your admin turn on short answers in Slack.</li><li>Shows you what Claude has read.</li></ul></div>
            <div><h3>What you should know</h3><ul><li>What Claude reads becomes part of your Claude conversation. Mitra can't take it back.</li><li>Files aren't end-to-end encrypted, so whoever runs Mitra could technically reach them.</li><li>In a workspace, admins can open every document there. They can't open personal libraries.</li></ul></div>
          </div>
        </div></section>
        <section className="last"><div className="wrap"><h2>Start with the document you're always looking for</h2><a className="cta" href="/sign-up">Create a free account</a></div></section>
      </main>
      <footer>
        <div className="wrap">
          <nav aria-label="Footer"><a href="#how">How it works</a><a href="#teams">For companies</a><a href="#privacy">Privacy</a><a href="/sign-up">Create account</a><a href="/sign-in">Sign in</a></nav>
          <p>Mitra means friend. It works with Claude, ChatGPT and Slack, but isn&apos;t made by any of them.</p>
        </div>
        <Hillside />
      </footer>
    </div>
  );
}
