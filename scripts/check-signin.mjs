// Checks sign-up and sign-in on a running copy: node scripts/check-signin.mjs http://localhost:3000 [sign-ins]
const base = process.argv[2], rounds = Number(process.argv[3] ?? 1);
const email = `check-${Date.now()}@example.com`, password = crypto.randomUUID();
let failed = 0;
const post = (path, body, headers = {}) =>
  fetch(`${base}/api/auth${path}`, { method: "POST", headers: { "content-type": "application/json", origin: base, ...headers }, body: JSON.stringify(body) });
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, detail); };
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

let r = await post("/sign-up/email", { name: "Check", email, password, accountType: "admin" });
check("unknown account type is refused", r.status === 400, r.status);
r = await post("/sign-up/email", { name: "Check", email, password, accountType: "personal" });
check("sign up", r.status === 200, r.status);
const cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
r = await fetch(`${base}/api/auth/get-session`, { headers: { cookie } });
check("signed in after sign-up", (await r.json())?.user?.accountType === "personal", r.status);
r = await post("/update-user", { accountType: "company" }, { cookie });
check("account type can't be changed", r.status === 404, r.status);
await wait(11);
r = await post("/sign-in/email", { email, password: "wrong-password" });
check("wrong password is refused", r.status === 401, r.status);
const times = [];
for (let i = 0; i < rounds; i++) {
  await wait(11); // slower than the limit on repeated sign-ins
  const t = performance.now();
  r = await post("/sign-in/email", { email, password });
  times.push(Math.round(performance.now() - t));
  if (r.status !== 200) check(`sign in ${i + 1}`, false, `${r.status} ${(await r.text()).slice(0, 120)}`);
}
check(`${rounds} sign-in(s) finished`, true, `${times.join(", ")} ms`);
process.exit(failed ? 1 : 0);
