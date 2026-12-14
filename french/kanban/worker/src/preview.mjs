import kanban from "./index.js";

export { Board } from "./index.js";

let signingKeys;

async function accessEmail(request, { PREVIEW_ACCESS_TEAM, PREVIEW_ACCESS_AUD }) {
  const assertion = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!assertion || assertion.length > 8192) return null;

  const parts = assertion.split(".");
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const decode = (value) => Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (byte) => byte.charCodeAt(0));
  const json = (value) => JSON.parse(new TextDecoder().decode(decode(value)));
  const issuer = `https://${PREVIEW_ACCESS_TEAM}.cloudflareaccess.com`;
  try {
    const { alg, kid } = json(header);
    const claims = json(payload);
    const now = Date.now() / 1000;
    if (
      alg !== "RS256" || typeof kid !== "string" || claims.iss !== issuer ||
      !Array.isArray(claims.aud) || !claims.aud.includes(PREVIEW_ACCESS_AUD) ||
      !Number.isFinite(claims.exp) || claims.exp <= now ||
      (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now)) ||
      typeof claims.email !== "string" || !claims.email
    ) return null;

    if (signingKeys?.issuer !== issuer || signingKeys.expires < now || !signingKeys.keys.some((key) => key.kid === kid)) {
      const response = await fetch(`${issuer}/cdn-cgi/access/certs`, { redirect: "error" });
      if (!response.ok) return null;
      const { keys } = await response.json();
      signingKeys = { issuer, keys, expires: now + 300 };
    }
    const jwk = signingKeys.keys.find((key) => key.kid === kid);
    if (!jwk) return null;
    const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
    const key = await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["verify"]);
    const signed = new TextEncoder().encode(`${header}.${payload}`);
    return await crypto.subtle.verify(algorithm, key, decode(signature), signed) ? claims.email : null;
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/kanban/agent-api/")) {
      return kanban.fetch(request, env, ctx);
    }
    if (pathname.startsWith("/kanban/api/")) {
      const email = await accessEmail(request, env);
      if (!email) {
        const message = request.headers.has("Cf-Access-Jwt-Assertion")
          ? "The preview could not verify your sign-in. Check the Cloudflare Access team and audience for this preview."
          : "Cloudflare Access did not supply a sign-in. Check that Access protects this Worker’s previews, then reload the board.";
        return Response.json({ error: "preview_access_unavailable", message }, {
          status: 403,
          headers: { "Cache-Control": "no-store" },
        });
      }
      return kanban.fetch(request, { ...env, KANBAN_PREVIEW_USER: email }, ctx);
    }
    return env.ASSETS.fetch(request);
  },
};
