// Runs the built site for the tests, with its own database, a made-up Slack secret and a stand-in AI.
// Usage: node tests/server.mjs [port] [folder for the database]
import { spawn, spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";

const [port = "3100", state = ".wrangler/test"] = process.argv.slice(2), address = `http://localhost:${port}`;
const config = JSON.parse(await readFile("dist/server/wrangler.json", "utf8"));
delete config.ai;
config.services = [{ binding: "AI", service: "fake-ai", entrypoint: "FakeAI" }];
await writeFile("dist/server/wrangler.test.json", JSON.stringify(config));
await writeFile("dist/server/fake-ai.json", JSON.stringify({ name: "fake-ai", main: "../../tests/fake-ai.mjs", compatibility_date: config.compatibility_date }));
const wrangler = ["node_modules/wrangler/bin/wrangler.js"], env = { ...process.env, CI: "1" };
const made = spawnSync(process.execPath, [...wrangler, "d1", "migrations", "apply", "mitra", "--local", "--persist-to", state], { stdio: "inherit", env });
if (made.status) process.exit(made.status);
spawn(process.execPath, [...wrangler, "dev", "--config", "dist/server/wrangler.test.json", "--config", "dist/server/fake-ai.json", "--port", port, "--local-upstream", `localhost:${port}`, "--upstream-protocol", "http", "--persist-to", state,
  "--var", `BETTER_AUTH_URL:${address}`, "SLACK_SIGNING_SECRET:test-signing-secret", "SLACK_HOOKS:http://127.0.0.1:"], { stdio: "inherit", env })
  .on("exit", (code) => process.exit(code ?? 1));
