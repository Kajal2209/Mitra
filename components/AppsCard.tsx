/** The dashboard's short word on connected apps. The Connections page has the rest. */
export default function AppsCard({ connected }: { connected: string[] }) {
  return (
    <div className="soon">
      <b>{connected.length ? `${new Intl.ListFormat("en-GB").format(connected)} ${connected.length === 1 ? "is" : "are"} connected` : "Ask Claude about these"}</b>
      <p>{connected.length ? "Ask there about your documents." : "Connect Claude, ChatGPT or Slack, then ask there."} <a href="/connections">{connected.length ? "Manage connections" : "Connect an app"}</a></p>
    </div>
  );
}
