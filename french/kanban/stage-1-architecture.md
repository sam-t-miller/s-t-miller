# Kanban Stage 1 — Cloudflare architecture and access

Status: Stage 1 complete — 11 December 2026. The Rust Worker runs on staging with SQLite storage and Cloudflare Access. Anonymous requests redirect to sign-in, and the owner confirmed a signed-in change stayed saved after reloading.

Architecture correction — 12 December 2026: GitHub Pages is the frontend host; Cloudflare hosts the Rust API and SQLite-backed Durable Object. The Stage 1 browser probe and subsequent Worker-hosted board are POC implementations, not the selected frontend hosting model. [Stage 2a in the plan](plan.md#stage-2a--migrate-the-existing-poc-before-continuing) tracks the migration; the Stage 1 evidence below remains historical evidence, not proof of the target hosting setup.

## Stage 1 status

- The project owner confirmed in this task that `stmiller.me` DNS is managed in Cloudflare and that Cloudflare account access is available.
- Cloudflare's docs support Rust Workers through `workers-rs`, Durable Object bindings, and SQLite-backed Durable Objects. The staging deployment and signed-in storage check also verified this combination in the owner's account.
- Local setup completed on 11 December 2026: Rust's `wasm32-unknown-unknown` target, Node 24.24.0 through the existing nvm installation, `worker-build` 0.9.0, and project-local Wrangler 4.173.1 are installed. Wrangler requires Node 22.19 or newer; select Node 24 in the shell before running it.
- The minimal probe lives in `worker/`. Its initial temporary bearer-token guard was replaced with Cloudflare's authenticated `ctx.access` runtime context so the owner can verify storage directly in a signed-in browser. `npm run verify-local` confirmed anonymous/forged-header rejection, the browser page, same-origin write enforcement, atomic concurrent increments, persistence across runtime restart, and `Cache-Control: no-store` responses. Local Access simulation is not evidence of a live authenticated request.
- Cloudflare device login completed successfully. The CLI session has account/user/zone read, Workers write, and Workers Scripts write scopes. `workers_scripts:write` is required for the current Workers API; the legacy `workers:write` scope alone was insufficient. Credentials are stored by Wrangler outside the checkout and are not committed.
- Live API reads confirmed account `a85e36351977a9f132c892aaac1c5f86` owns the active `stmiller.me` zone (`b4993456df13e77a5c3a50626f9d1620`). The Workers script list was empty before the staging deployment attempt.
- The first staging upload was rejected with Cloudflare error `10063` because the account had no `workers.dev` subdomain. The owner opened Workers & Pages, which assigned `2xtcgwrjb8.workers.dev`. The subsequent upload succeeded: Worker `kanban-stage-1`, version `f007d2e8-81e5-4c77-8063-0b2eac7c0321` (11 December 2026). Cloudflare reported a 3 ms Worker startup time; this is not per-request CPU measurement.
- Live API reads confirmed SQLite-backed namespace `414c7a87789c4da4ae4a0f5b256cd698` (`kanban-stage-1_BoardProbe`, `use_sqlite: true`) was created. No production domain route is configured. This confirms provisioning, not live SQL read/write.
- The owner completed Zero Trust Free setup and applied Worker-level Access with **All traffic** and **Cloudflare account** in the dashboard. This allows Cloudflare account members; future additional human users should be reviewed through the owner's allowlist policy. Desktop control of Chrome was not approved, so dashboard setup was completed by the owner.
- The browser probe is deployed as version `f975ac57-d71c-4390-a7d4-65e881124080` at `https://kanban-stage-1.2xtcgwrjb8.workers.dev/`. The workers.dev endpoint is enabled; preview URLs remain disabled. Cloudflare reported 9 ms startup time, which is not per-request CPU usage.
- Live anonymous GET requests to `/` and `/probe`, including forged Access assertion headers/cookies, both returned HTTP 302 to `hidden-limit-7fd9.cloudflareaccess.com` sign-in without exposing the counter. The Rust handler independently requires Cloudflare's authenticated runtime context and rejects cross-origin POSTs.
- The CLI could not inspect the Access organization (403), and its application-list response was empty despite the live Access gate. The recorded policy choice comes from the owner's dashboard actions; the redirect checks confirm enforcement at the staging URL.
- On 11 December 2026, the owner opened the live staging page, signed in, saved a test change, and confirmed the value stayed saved after reloading. This completes Stage 1's live SQLite read/write and human-access checks.
- Later verification remains: a signed-in identity outside the allow policy, the domain's current proxied DNS/origin configuration, backup restore, and representative per-request CPU usage. These remain production-readiness work in the later stages; the staging success is not evidence that those checks passed.

### Exit evidence

| Stage 1 requirement | Evidence |
| --- | --- |
| Rust Worker deployed to staging | `kanban-stage-1` at the workers.dev URL above; Stage 1 verification version `f975ac57-d71c-4390-a7d4-65e881124080`. |
| SQLite-backed Durable Object reads and writes | Cloudflare namespace reports `use_sqlite: true`; owner confirmed the live saved value persisted after page reload. Local checks also covered persistence across a runtime restart and concurrent writes. |
| Cloudflare Access gates human access | Anonymous and forged-header requests redirect to Access sign-in; the owner successfully signed in and saved a change. |
| Architecture and operating approach recorded | The sections below define the initial schema, API/auth boundaries, deployment prerequisites, migration/backup approach, Free-plan limits, and quota failure behavior. |

## Target service layout

- GitHub Pages serves the personal site, `/french/`, and the Kanban static frontend at `https://stmiller.me/kanban/`. Kanban HTML, CSS, JavaScript, and assets belong in the Pages deployment; the Worker must not embed or serve them.
- Cloudflare proxies the existing hostname and provides Access authentication. Route only `stmiller.me/kanban/api/*` to the Worker, plus `stmiller.me/kanban/agent-api/*` when the agent API is enabled. Keep frontend requests on the GitHub Pages origin; do not route all `/kanban/*` traffic to the Worker. Inspect existing DNS/origin behavior and verify `/` and `/french/` before and after cutover.
- The frontend calls `/kanban/api/*` on the same origin. Keep browser mutation origin validation; no separate API hostname or CORS configuration is needed for this design.
- Use a thin Rust Worker router and one SQLite-backed Durable Object instance for all board data. The Worker validates requests and forwards board operations to the object. The Durable Object is the only writable source of truth and serializes state changes.
- The Stage 1 proof used a staging Worker hostname. That deployment proves backend storage and staging Access only. Review the origin and existing DNS records before adding the narrow custom-domain API route during Stage 2a.
- Protect the canonical board pages and human API with Cloudflare Access and an owner-managed allow policy. The Worker must reject owner operations unless Access authenticated the invocation, including through alternate Worker hostnames. The staging POC uses Cloudflare's validated `ctx.access` runtime context; verify the supported identity mechanism on the custom-domain route during migration. If consuming JWTs directly, verify signature, issuer, audience, and expiry. Never trust an unsigned request header.
- Static files contain no tickets or secrets. Access protects the canonical board URL, but a directly accessible GitHub Pages origin may expose the static shell. All ticket reads and writes remain authenticated API operations, so the shell alone grants no access to board data.
- Local-agent operations use HTTPS bearer tokens on `/kanban/agent-api/*`. A narrow Access public path override may let machine calls reach the Worker without a browser login; every such Worker request must require and validate the agent token. Never treat Access bypass as agent authentication. Cloudflare warns that public/bypass paths lose Access enforcement and logging, so scope this exception to the exact machine API path.

### Stage 2a migration evidence

The former POC served its HTML from the Worker. Stage 2a moves the frontend to Pages and keeps the Rust Worker on a narrow API route. Current status, updated 13 December 2026:

- PR [#14](https://github.com/sam-t-miller/s-t-miller/pull/14) is merged. GitHub Pages deployment run [49058943523](https://github.com/sam-t-miller/s-t-miller/actions/runs/49058943523) succeeded. Workflow `.github/workflows/pages.yml` stages the French app and Kanban board at `/french/` and `/kanban/`.
- Worker `kanban-stage-1`, active version `e2664816-9e62-4492-b876-c46ddbfbd11a`, now accepts only `/kanban/api/*`. Its sole custom route is `stmiller.me/kanban/api/*`; the `workers.dev` endpoint remains Access-gated and is not a frontend host.
- Cloudflare Access application `Kanban board and API` protects the `stmiller.me/kanban/*` path and the existing Worker destination with the same **Cloudflare account members — Allow** policy. Anonymous HTTPS requests to `/kanban/api/tickets` and `/kanban/` receive HTTP 302 to Access. The owner confirmed a signed-in read and a move/return to Ready that persisted after refresh on the custom domain, confirming Access identity propagation to the Worker.
- The four apex A records still point to GitHub Pages, but now resolve to Cloudflare proxy addresses (`172.67.167.106` and `104.21.65.216`). The `www` CNAME and mail DNS records were left unchanged.
- The existing `BOARD` binding remains attached to SQLite namespace `kanban-stage-1_Board`, namespace ID `dd7a7f439e5e467c83a4d455ca7f4790`. It contains object `kanban-board`, ID `c4e1f788d04731698b9e206042636f9f642eac8db6ed8267ce3aec30a57954fd`. The pre-cutover authenticated API returned the existing single Ready ticket. Use 12 December 2026 05:24 UTC as the PITR recovery target; SQLite-backed Durable Objects retain 30 days of point-in-time history.
- After deployment, `/french/` returned HTTP 200 and `/` returned the pre-existing GitHub Pages 404. The owner confirmed that the same existing Ready ticket is visible from a second signed-in client, closing Stage 2a.

### Stage 2a rollback

- If Pages serves a bad release, revert the release commit on `main` and let the Pages workflow publish the previous artifact.
- If the API regresses or its Access identity check fails, remove only `stmiller.me/kanban/api/*` or roll `kanban-stage-1` back to the last known good version. Keep Access and apex proxying enabled while the API is unavailable; rollback does not modify Durable Object data.
- Never delete the `kanban-stage-1_Board` namespace or `kanban-board` object for a code rollback. The pre-cutover PITR target is 12 December 2026 05:24 UTC; use it only for data recovery because restoring can undo later ticket changes.

## Data and migrations

Initial SQLite tables (refine during Stage 2):

```sql
CREATE TABLE schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE tickets (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('todo','ready','in_progress','blocked','review','done')),
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  claimed_by TEXT,
  claim_expires_at TEXT
);

CREATE TABLE agent_tokens (
  token_hash BLOB PRIMARY KEY,
  agent_id TEXT NOT NULL,
  scopes TEXT NOT NULL,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);
```

Tickets use opaque stable IDs. Keep ordering values scoped to a status, with deterministic `position, id` ordering. Mutations that move/reorder a ticket update status and position in one SQLite transaction. The exact ordering transitions, claim lease rules, constraints, and acceptance scenarios are Stage 2 work.

Apply versioned SQL migrations transactionally from code bundled with the Worker. Read the highest applied migration at object startup, apply missing versions in order, and record each version in the same transaction as its DDL. Do not use `CREATE TABLE IF NOT EXISTS` as a substitute for versioned schema evolution.

SQLite-backed Durable Objects provide point-in-time recovery (PITR) for the previous 30 days. Use PITR for operator error recovery, and add a documented, owner-only logical export before production data is relied on. Keep exports encrypted and outside the repository. Before launch, rehearse a restore into a separate staging object and document that PITR is not a portable long-term backup. No automatic second writable copy is permitted.

## API and authorization boundary

Use JSON over HTTPS; return consistent JSON errors with a request ID. Do not log authorization headers, raw tokens, ticket descriptions, or Access assertions.

| Operation | Caller | Authorization and behavior |
| --- | --- | --- |
| `GET /kanban/api/tickets` | Access-authenticated owner | Return all tickets grouped by status and ordered by position then stable ID. |
| `POST /kanban/api/tickets` | Access-authenticated owner | Create a ticket with title and description; initialize it at the bottom of Ready. |
| `PATCH /kanban/api/tickets/{id}` | Access-authenticated owner | Owner can edit and move/reorder any ticket; validate status and transition rules. |
| `GET /kanban/agent-api/ready` | Agent bearer token | Requires `tickets:read-ready`; returns Ready tickets in board order. |
| `POST /kanban/agent-api/claim-next` | Agent bearer token | Requires `tickets:claim`; atomically claim the top Ready ticket, or return an explicit empty/capacity result. Never create a duplicate active claim. |
| `PATCH /kanban/agent-api/tickets/{id}/status` | Agent bearer token | Requires `tickets:update-claimed`; update only a ticket currently claimed by that token's agent. |
| `POST /kanban/agent-api/tickets/{id}/lease` | Agent bearer token | Requires `tickets:renew-claimed`; renew only the caller's active claim. |

Mint one high-entropy random token per local agent. Store only a cryptographic hash (SHA-256 is adequate for unguessable random bearer secrets) plus identity, scopes, issue time, and revocation time. Compare hashes safely; revoke by setting `revoked_at`, and rotate by issuing a new token and revoking the old one. Keep token values in the operator's secret store outside this checkout. Never put credentials in URLs, browser code, logs, or source control. Owner-only token issuance/revocation procedure must be documented before agent access is enabled.

Agent responses must not permit arbitrary ticket edits, owner actions, claim reassignment, or mutation of another agent's claimed ticket. The Worker checks token hash, revocation, scope, and claim ownership on every agent request. The object rechecks authorization-relevant inputs passed from the Worker and performs mutation atomically.

## Limits and failure behavior

Current Cloudflare documentation lists these Workers Free limits (recheck before production because plan quotas can change):

- Ordinary Worker HTTP requests: 100,000/day; active CPU: 10 ms/request.
- SQLite-backed Durable Objects are available on Free. Durable Object requests: 100,000/day; duration allocation: 13,000 GB-s/day; SQL rows read: 5 million/day; SQL rows written: 100,000/day; SQLite storage: 5 GB/account and 1 GB/object.
- Durable Object invocation CPU defaults to 30 seconds. This is separate from the 10 ms ordinary Worker limit; measure router and object CPU separately.
- Exceeding a Free quota rejects further operations of that type until its quota reset. At the object storage ceiling, SQLite writes fail with `SQLITE_FULL`; reads and deletes continue to work.

Return a stable `503 service_unavailable` response with a request ID when an operation cannot be completed because of an upstream quota, overload, or storage failure. Return `429 rate_limited` when the application can identify a request limit. The UI must say the change was not saved, preserve the user's unsent form contents in memory, and offer retry; it must not silently claim success. Avoid automatically retrying non-idempotent creates. Add idempotency keys for create/claim requests before relying on retries. Reads may show a clear unavailable state; do not display stale board state as current. Explain that daily quota failures may recover at 00:00 UTC and storage-cap failures require owner cleanup or a plan change. Alert operators without putting secrets or ticket text in logs.

## Deployment prerequisites and Stage 1 proof

1. Install/enable Wrangler and `wasm32-unknown-unknown`; verify the Rust toolchain can build a minimal Worker and SQLite Durable Object.
2. Authenticate Wrangler through the owner's existing Cloudflare login (or a least-privilege deployment token held outside the repo). Confirm account and zone IDs without recording credentials.
3. Create a staging Worker and SQLite-backed Durable Object migration using `new_sqlite_classes`. Deploy a minimal read/write probe and confirm a value persists across separate requests/restarts.
4. Configure a staging Access application, owner allow policy, and test both an allowed identity and a denied identity. Test machine-token authentication separately, including invalid, revoked, and insufficient-scope tokens.
5. Record the staging URL, Worker name, applicable DNS state, test results, and rollback steps here. Then review production DNS/origin behavior before adding any production route.

The probe's configuration enables only its staging workers.dev endpoint, disables preview endpoints, and defines no production routes. It requires Cloudflare Access authentication and has no staging bearer secret. The eventual per-agent authorization system remains separate. The owner completed the final Stage 1 browser check: sign-in, saving a test change, and confirming the value persisted after reload.

## References

- [Cloudflare Rust Workers](https://developers.cloudflare.com/workers/languages/rust/)
- [Worker-level Access and validated runtime identity](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)
- [Rust workers-rs bindings and SQLite Durable Object example](https://github.com/cloudflare/workers-rs#sqlite-storage-in-durable-objects)
- [SQLite-backed Durable Object storage, transactions, and PITR](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)
- [Durable Object limits](https://developers.cloudflare.com/durable-objects/platform/limits/)
- [Durable Object Free-plan pricing and quotas](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- [Workers Free-plan limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Access application paths and policy inheritance](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/app-paths/)
- [Access path overrides for public endpoints](https://developers.cloudflare.com/api/resources/zero_trust/subresources/access/subresources/applications/methods/create/)
- [Worker zone routes and proxied DNS requirements](https://developers.cloudflare.com/workers/configuration/routing/routes/)
