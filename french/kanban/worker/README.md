# Kanban board Worker

The target architecture uses this Rust Worker only for the Kanban API and the
SQLite-backed `Board` Durable Object. GitHub Pages serves the static frontend at
`https://stmiller.me/kanban/`. Cloudflare provides proxying and Access, with a
narrow `/kanban/api/*` Worker route and a later `/kanban/agent-api/*` route.
Frontend requests continue to the GitHub Pages origin; there is no catch-all
`/kanban/*` Worker route in the target design.

**Stage 2a migration in progress — 13 December 2026:** PR [#14](https://github.com/sam-t-miller/s-t-miller/pull/14) is merged, and Pages deployment run [49058943523](https://github.com/sam-t-miller/s-t-miller/actions/runs/49058943523) succeeded. Worker `kanban-stage-1` version `e2664816-9e62-4492-b876-c46ddbfbd11a` handles only `/kanban/api/*` at `stmiller.me/kanban/api/*`. Apex A records are proxied; `www` and mail records are unchanged. Access protects `stmiller.me/kanban/*` and the existing workers.dev URL with the Cloudflare account-members Allow policy. Anonymous API and board requests redirect to Access. The owner confirmed the existing ticket loads, can be moved and returned to Ready, and persists after refresh. `/french/` returns HTTP 200 and `/` remains the pre-existing GitHub Pages 404. A second-client check is the remaining Stage 2a gate. See [Stage 2a in the plan](../plan.md#stage-2a--migrate-the-existing-poc-before-continuing).

## Stage 2a completion checks

- **Complete:** publish the board HTML through Pages at `/kanban/`; the Worker
  returns 404 for UI and other non-API paths.
- **Complete:** call the API at same-origin `/kanban/api/*` and route only those
  requests to the Worker. Browser mutation origin checks remain enabled.
- **Complete:** protect canonical board pages and the human API with Access.
  Anonymous canonical requests are denied with a login redirect; the owner
  confirmed the authenticated custom-domain read and mutation path. Static Pages
  files contain no ticket data or secrets.
- **Complete:** preserve the existing `Board` namespace and `kanban-board` object
  identity, ticket IDs/order, schema migration history, and historical
  `BoardProbe` data. The pre-cutover PITR recovery target is 12 December 2026
  05:24 UTC, within the 30-day SQLite history window.
- **Remaining:** verify the existing ticket and its move/return are visible from
  a second client. Then record the final verification in this README and the
  architecture note before marking the migration complete.

### Rollback

- For a bad Pages release, revert the release commit on `main` and let the Pages
  workflow publish the previous artifact.
- For an API regression or Access identity failure, remove only the
  `stmiller.me/kanban/api/*` route or roll `kanban-stage-1` back to its last known
  good version. Keep Access and apex proxying enabled while the API is offline.
- Do not delete or reset the Durable Object namespace or `kanban-board` object.
  Restore the 12 December PITR target only for data recovery because it can undo
  later ticket changes.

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
Access login redirect. The owner confirmed signed-in ticket reads and a move that
persisted after refresh on the custom domain. A second-client check remains.

Ticket schema migrations are versioned in SQLite's `schema_migrations` table.
The Durable Object is the sole writable source of truth. The Worker returns a
clear error response when the board is unavailable; it does not report a
failed save as success. Automatic retries are not enabled.

The Stage 1 probe deployment and verification evidence remain recorded in
`../stage-1-architecture.md`. The Stage 1-only local probe verifier is retained
as historical material and no longer targets the current routes.
