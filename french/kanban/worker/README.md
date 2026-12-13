# Kanban board Worker

The target architecture uses this Rust Worker only for the Kanban API and the
SQLite-backed `Board` Durable Object. GitHub Pages serves the static frontend at
`https://stmiller.me/kanban/`. Cloudflare provides proxying and Access, with a
narrow `/kanban/api/*` Worker route and a later `/kanban/agent-api/*` route.
Frontend requests continue to the GitHub Pages origin; there is no catch-all
`/kanban/*` Worker route in the target design.

**Stage 2a migration in progress — 13 December 2026:** Worker
`kanban-stage-1` version `e2664816-9e62-4492-b876-c46ddbfbd11a` handles only
`/kanban/api/*` and is routed at `stmiller.me/kanban/api/*`. The apex A records
are proxied through Cloudflare; `www` and mail records are unchanged. Access
protects `stmiller.me/kanban/*` and the existing workers.dev Worker URL using
the Cloudflare account-members Allow policy. Read-only HTTPS checks confirmed
anonymous requests to both the canonical API and board path redirect to Access.
The GitHub Pages workflow and static board are prepared locally but have not
been merged or published. Authenticated custom-route behavior, board mutations,
cross-client persistence, and the post-deploy `/` and `/french/` checks remain
before Stage 2a can close. See [Stage 2a in the plan](../plan.md#stage-2a--migrate-the-existing-poc-before-continuing).

## Stage 2a completion checks

- Publish the board HTML and assets through GitHub Pages at `/kanban/`; the
  current Worker already returns 404 for UI and other non-API paths.
- Call the API at same-origin `/kanban/api/*` and route only those requests to
  the Worker. Preserve browser mutation origin checks.
- Protect the canonical board pages and human API with Access. Verify validated
  identity on the custom-domain route and reject unauthenticated API requests
  through alternate hostnames too. If validating Access JWTs directly, check
  signature, issuer, audience, and expiry. Static Pages files contain no ticket
  data or secrets, including when the Pages origin is accessed directly.
- Preserve the existing `Board` namespace and `kanban-board` object identity,
  ticket IDs/order, schema migration history, and historical `BoardProbe` data.
  Record a recoverable backup/restore point and rollback procedure before cutover.
- Verify Pages serves the frontend, the Worker serves only the API, existing
  tickets persist, authenticated create/edit/move works after reload and on a
  second client, denied access exposes no data, and `/` and `/french/` still work.
  Record the resulting deployment, routes, Access policy, and evidence in this
  README and the architecture note before marking the migration complete.

## Local build and preview

Install Node 22.19+ (Node 24 is recommended), Rust's `wasm32-unknown-unknown`
target, and `worker-build` 0.9.0. Select Node 24 with `nvm use 24` when using
nvm, then run `npm ci` in this directory. `npm run dry-run` compiles the Rust
Worker and checks Wrangler's upload bundle without deploying it.

`npm run dev` starts Wrangler locally. For a local browser preview, use a
temporary, uncommitted Wrangler config with the local Access simulation:

```toml
[access.dev]
aud = "local-dev"
```

The simulation only lets the local Worker handler exercise its authenticated
code path. It is not proof of live Cloudflare Access login. Never add the local
simulation to the deployed config.

## Historical POC routes

These routes describe the previous Worker-hosted UI deployment; they are not
the routes in the current version.

- `GET /` and `GET /kanban/` serve the board UI.
- `GET /api/tickets` lists tickets in board and column order.
- `POST /api/tickets` creates a ticket at the bottom of Ready. JSON body:
  `{"title":"...","description":"..."}`.
- `PATCH /api/tickets/{id}` edits title/description and/or moves or reorders a
  ticket. JSON fields are `title`, `description`, `status`, `before_id`, and
  `after_id`. Numeric positions are server-managed.

The deployed POC routes require Cloudflare's validated `ctx.access` runtime
context. API mutations additionally require a same-origin request. The UI
contains no agent token or other credential. Agent endpoints are not enabled
yet; their token and claim rules are specified in `../stage-2-ticket-model.md`
for a later stage.

The deployed migration version requires `/kanban/api/*`, strips the `/kanban`
prefix before forwarding to the existing `Board` object, and returns 404 for UI
and other paths. It retains the existing `BOARD` binding, `kanban-board` object
name, and migration tags. Anonymous requests to the custom API route return an
Access login redirect. The remaining deployment gate is a signed-in request to
confirm `ctx.access` identity propagation on that custom-domain route.

Ticket schema migrations are versioned in SQLite's `schema_migrations` table.
The Durable Object is the sole writable source of truth. The Worker returns a
clear error response when the board is unavailable; it does not report a
failed save as success. Automatic retries are not enabled.

The Stage 1 probe deployment and verification evidence remain recorded in
`../stage-1-architecture.md`. The Stage 1-only local probe verifier is retained
as historical material and no longer targets the current routes.
