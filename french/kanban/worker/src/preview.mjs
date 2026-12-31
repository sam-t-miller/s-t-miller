import Kanban from "./index.js";

export { Board } from "./index.js";

let signingKeys;

async function verifyAccess(request, { PREVIEW_ACCESS_TEAM, PREVIEW_ACCESS_AUD }) {
  const assertion = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!assertion) return { failure: "missing" };
  if (assertion.length > 8192) return { failure: "format" };

  const parts = assertion.split(".");
  if (parts.length !== 3) return { failure: "format" };
  const [header, payload, signature] = parts;
  const decode = (value) => Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (byte) => byte.charCodeAt(0));
  const json = (value) => JSON.parse(new TextDecoder().decode(decode(value)));
  const issuer = `https://${PREVIEW_ACCESS_TEAM}.cloudflareaccess.com`;
  let stage = "format";
  try {
    const { alg, kid } = json(header);
    const claims = json(payload);
    const now = Date.now() / 1000;
    if (alg !== "RS256" || typeof kid !== "string") return { failure: "format" };
    if (claims.iss !== issuer) return { failure: "issuer" };
    if (!Array.isArray(claims.aud) || !claims.aud.includes(PREVIEW_ACCESS_AUD)) return { failure: "audience" };
    if (!Number.isFinite(claims.exp) || claims.exp <= now) return { failure: "expiry" };
    if (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now)) return { failure: "start-time" };
    if (typeof claims.email !== "string" || !claims.email) return { failure: "email" };

    stage = "key-fetch";
    if (signingKeys?.issuer !== issuer || signingKeys.expires < now || !signingKeys.keys.some((key) => key.kid === kid)) {
      // The preview compatibility date predates fetch_redirect_error.
      // Reject redirects here without following them to another key source.
      const response = await fetch(`${issuer}/cdn-cgi/access/certs`, { redirect: "manual" });
      if (!response.ok) {
        console.warn({
          event: "preview_access_verification_failed",
          component: "preview",
          failure_kind: "access_key_fetch",
          status: response.status,
        });
        return { failure: `key-fetch-${response.status}` };
      }
      stage = "key-format";
      const { keys } = await response.json();
      if (!Array.isArray(keys)) return { failure: stage };
      signingKeys = { issuer, keys, expires: now + 300 };
    }
    stage = "key-selection";
    const jwk = signingKeys.keys.find((key) => key.kid === kid);
    if (!jwk) return { failure: stage };
    stage = "key-import";
    const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
    const key = await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["verify"]);
    stage = "signature";
    const signed = new TextEncoder().encode(`${header}.${payload}`);
    if (!await crypto.subtle.verify(algorithm, key, decode(signature), signed)) return { failure: stage };
    return { email: claims.email };
  } catch {
    return { failure: stage };
  }
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/kanban/agent-api/")) {
      return new Kanban(ctx, env).fetch(request);
    }
    if (pathname.startsWith("/kanban/api/")) {
      const { email, failure } = await verifyAccess(request, env);
      if (!email) {
        // Report only the failed check, never the assertion or its claims.
        const message = failure === "missing"
          ? "Cloudflare Access did not supply a sign-in. Check that Access protects this Worker’s previews, then reload the board."
          : `The preview could not verify your sign-in (Access check: ${failure}).`;
        return Response.json({ error: "preview_access_unavailable", message }, {
          status: 403,
          headers: { "Cache-Control": "no-store" },
        });
      }
      const bindings = { ...env, KANBAN_PREVIEW_USER: email };
      return new Kanban(ctx, bindings).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
