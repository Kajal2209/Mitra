// Saves ChatGPT's published app details and public keys to lib/chatgpt.json, on every build.
// chatgpt.com refuses requests from Cloudflare Workers, so Mitra can't read them while running.
// If they can't be read now, the last good copy stays. OpenAI changes the keys at times: if
// ChatGPT suddenly can't connect, publish again to get the new ones.
import { readFile, writeFile } from "node:fs/promises";

const file = new URL("../lib/chatgpt.json", import.meta.url);
const get = async (name) => {
  const response = await fetch(`https://chatgpt.com/oauth/${name}.json`, { redirect: "error", signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`${name} answered ${response.status}`);
  return response.json();
};
try {
  const [client, jwks] = await Promise.all([get("client"), get("jwks")]);
  const sound = client.client_id === "https://chatgpt.com/oauth/client.json" && client.jwks_uri === "https://chatgpt.com/oauth/jwks.json"
    && client.token_endpoint_auth_method === "private_key_jwt" && client.redirect_uris.every((u) => new URL(u).origin === "https://chatgpt.com")
    && jwks.keys.length > 0 && jwks.keys.every((k) => k.kty === "RSA" && !k.d);
  if (!sound) throw new Error("the details have changed shape, so check them by hand");
  const text = `${JSON.stringify({ client, jwks }, null, 2)}\n`;
  if (text !== (await readFile(file, "utf8").catch(() => ""))) await writeFile(file, text);
} catch (error) {
  await readFile(file); // without any copy, the build should fail
  console.warn(`Kept the saved ChatGPT details: ${error.message}`);
}
