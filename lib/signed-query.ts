/** Rebuilds the request Claude started from a page's address, or "" if there isn't one. */
export function signedQuery(params: Record<string, string | string[] | undefined>) {
  const all = Object.entries(params).flatMap(([key, value]) => [value ?? []].flat().map((v) => [key, v]));
  const signed = new Set(all.filter(([key]) => key === "ba_param").map(([, name]) => name));
  if (!params.sig || !signed.size) return "";
  return new URLSearchParams(all.filter(([key]) => key === "sig" || key === "ba_param" || signed.has(key))).toString();
}
