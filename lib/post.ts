/** Sends JSON and returns an error message, or null when it worked. */
export async function post(path: string, body: object | string, method = "POST"): Promise<{ error: string | null; data: any }> {
  for (let attempt = 1; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(path, typeof body === "string" ? { method, body } : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    } catch {
      return { error: "Couldn't reach Mitra. Check your connection and try again.", data: null };
    }
    // Cloudflare's free plan sometimes stops a password check when many arrive together.
    if (response.status === 503 && attempt < 4) {
      await new Promise((done) => setTimeout(done, attempt * 700));
      continue;
    }
    const data = await response.json().catch(() => null);
    return { error: response.ok ? null : ((data as any)?.message ?? "Something went wrong. Try again."), data };
  }
}
