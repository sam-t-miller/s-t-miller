# Kanban board Worker

The target architecture uses this Rust Worker only for the Kanban API and the
SQLite-backed `Board` Durable Object. GitHub Pages serves the static frontend at
`https://stmiller.me/kanban/`. Cloudflare provides proxying and Access, with a
narrow `/kanban/api/*` Worker route and a later `/kanban/agent-api/*` route.
Frontend requests continue to the GitHub Pages origin; there is no catch-all
`/kanban/*` Worker route in the target design.

**Stage 2a migration complete — 13 December 2026:** PR [#14](https://github.com/sam-t-miller/s-t-miller/pull/14) is merged, and Pages deployment run [49058943523](https://github.com/sam-t-miller/s-t-miller/actions/runs/49058943523) succeeded. Worker `kanban-stage-1` version `e2664816-9e62-4492-b876-c46ddbfbd11a` handles only `/kanban/api/*` at `stmiller.me/kanban/api/*`. Apex A records are proxied; `www` and mail records are unchanged. Access protects `stmiller.me/kanban/*` and the existing workers.dev URL with the Cloudflare account-members Allow policy. Anonymous API and board requests redirect to Access. The owner confirmed the existing ticket loads, can be moved and returned to Ready, and persists after refresh. `/french/` returns HTTP 200 and `/` remains the pre-existing GitHub Pages 404. The owner confirmed the same existing Ready ticket is visible from a second signed-in client. See [Stage 2a in the plan](../plan.md#stage-2a--migrate-the-existing-poc-before-continuing).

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
- **Complete:** the owner confirmed the existing Ready ticket is visible from
  a second signed-in client.

### Rollback

- For a bad Pages release, revert the release commit on `main` and let the Pages
  workflow publish the previous artifact.
- For an API regression or Access identity failure, remove only the
  `stmiller.me/kanban/api/*` route or roll `kanban-stage-1` back to its last known
  good version. Keep Access and apex proxying enabled while the API is offline.
- Do not delete or reset the Durable Object namespace or `kanban-board` object.
  Restore the 12 December PITR target only for data recovery because it can undo
  later ticket changes.

## Coordinated production releases

The Pages workflow builds and tests both components from the same Git commit.
The production job promotes the tested Worker bundle, checks that Cloudflare
reports that exact version at 100% traffic, then publishes the Pages artifact.
Production jobs run in order. Pull request checks run separately and cannot
interrupt a production deployment. If the Worker fails verification, the
current Pages release stays live.

Before enabling the workflow, add a Cloudflare API token named
`KANBAN_WORKER_DEPLOY_TOKEN` as a secret in the repository's `github-pages`
environment. Grant **Editor** on the existing `kanban-stage-1` Worker only.
The release uses Worker version uploads and deployments. Route and Access
changes belong to infrastructure configuration. [Cloudflare Worker roles](https://developers.cloudflare.com/workers/authorization/workers/) · [GitHub environment secrets](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments#environment-secrets).

Keep API changes backward-compatible with the board already published and with
open browser tabs. Add new routes or response fields before adopting them in
Pages. Retain the existing contract when introducing a new API version, and use
capability checks for new controls while the rollout propagates. Release
rollbacks through the workflow using a reviewed revert of the compatible pair.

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
persisted after refresh on the custom domain. The same ticket was visible on a second signed-in client.

Ticket schema migrations are versioned in SQLite's `schema_migrations` table.
The Durable Object is the sole writable source of truth. The Worker returns a
clear error response when the board is unavailable; it does not report a
failed save as success. Automatic retries are not enabled.

Ticket responses include an optional `pr_url`. The owner `PATCH /tickets/{id}`
request accepts `pr_url` as an HTTPS GitHub pull request URL; sending an empty
string clears it. The board exposes this field while a ticket is in Review and
shows a direct **Open pull request** link when it is set. Existing tickets
migrate with an empty value.

The Stage 1 probe deployment and verification evidence remain recorded in
`../stage-1-architecture.md`. The Stage 1-only local probe verifier is retained
as historical material and no longer targets the current routes.

## Stage 4 agent API

The Worker accepts machine requests addressed to
`https://stmiller.me/kanban/agent-api/`. The owner browser API uses Cloudflare
Access. The agent route is defined in `wrangler.toml`. On 13 December 2026,
Worker version `acf0675b-48c6-4ee7-8fc9-ca7b3aa1742c` was deployed and the
signed-in token form was verified. The machine path still redirects to
Cloudflare Access pending its path override. See the
[production operations runbook](../stage-5-production-operations.md) for
release verification, credentials, and recovery.

| Request | Scope | Result |
| --- | --- | --- |
| `GET /kanban/agent-api/ready` | `tickets:read-ready` | Ready tickets ordered by position and ticket ID. |
| `POST /kanban/agent-api/claim-next` | `tickets:claim` | JSON with `result` equal to `claimed`, `empty`, or `capacity`. A successful claim includes the ticket and its lease expiry. |
| `POST /kanban/agent-api/tickets/{id}/lease` | `tickets:renew-claimed` | Renew the caller's live claim for 24 hours and return the ticket. |
| `PATCH /kanban/agent-api/tickets/{id}/status` | `tickets:update-claimed` | Accept JSON with `status` set to `blocked`, `review`, or `in_progress`. The caller's lease stays active through Blocked and Review. The caller can resume its own claimed ticket from Blocked or Review to the top of In progress while preserving the lease, subject to the five-ticket limit. A Review transition may also include `pr_url` set to an HTTPS GitHub pull request URL. |
| `POST /kanban/agent-api/tickets/{id}/complete-merged` | `tickets:complete-merged` | Move a ticket from Review to Done after its linked pull request is merged; repeated calls for a Done ticket succeed. |

After the user replies to a question or gives review feedback in chat, the
agent can resume its own claimed Blocked or Review ticket through the same
status endpoint. The operation checks the agent's active claim and the
five-ticket limit, then keeps the existing lease. The owner board's **Resume
agent** and **Continue feedback** controls remain available for manual
administration.

### Complete tickets after a pull request merge

The `Complete Kanban ticket after merge` workflow runs for pull requests
merged into this repository's `main` branch. Put exactly one line in the PR
description to link its ticket:

```text
Kanban ticket: 5f327507-cc9c-49c0-bbba-e6207bced298
```

The workflow calls the narrow completion endpoint with a dedicated agent token.
Issue a token for agent ID `github-merged-pr` with only the
`tickets:complete-merged` scope, then save its 64-character hex token as the
GitHub Actions repository secret `KANBAN_DONE_TOKEN`. Do not reuse a general
agent token for this secret. The endpoint accepts only tickets in Review (or
already Done), so a merged PR cannot complete a ticket that is still in
progress, Ready, or Blocked. If no ticket marker is present, the workflow exits
without a board change.

Agents send a 32-byte random token encoded as hexadecimal in the HTTPS Bearer
header. SQLite holds only the SHA-256 digest of the encoded token alongside its
agent ID, scopes, and revocation timestamp. A claim request also requires an
`Idempotency-Key` of up to 128 ASCII letters, digits, hyphens, or underscores.
Use a fresh key for each intended claim and reuse it when retrying that claim.
The same token and key replay the original result for 48 hours, including
`empty` and `capacity`. The replayed lease timestamp identifies when a claim
expires. Claiming and recording its response happen in one SQLite transaction.

Claims stay active in In progress, Blocked, and Review. Moving a ticket to Done,
Ready, or To do clears its claim; lease expiry also returns it to Ready. The
board's **Resume agent** button moves a still claimed Blocked ticket back to
In progress without replacing its lease. For older paused claims, it grants a
new lease on the same ticket. **Release to Ready** clears an active or paused
claim and puts the ticket at the bottom of Ready. These manual controls require
the configured administrator; an agent can resume its own live Blocked or
Review claim through the status endpoint.

### Owner board ticket reads

`GET /kanban/api/tickets` returns the non-Done tickets for the initial board
view. Done history is loaded only when requested, ten records at a time, through
`GET /kanban/api/tickets/done/first` for the first page, then
`GET /kanban/api/tickets/done/{updated_at}/{ticket_id}` for later pages. The response is
`{"tickets":[...],"has_more":true|false}`. Pages are ordered by most recent
`updated_at` first, with ticket ID as a stable tie-breaker. The board starts
with the `first` cursor and advances from the last ticket returned.

### Owner quiz progress API

The quiz uses the same Cloudflare Access identity as the owner board. Only the
configured owner can use `/kanban/api/quiz-progress`; agent Bearer tokens do
not grant access. The Worker stores quiz changes in the separate SQLite Durable
Object instance `personal-quiz-progress`, leaving `kanban-board` ticket data
untouched.

The quiz makes a same-origin read on startup using the browser's existing
Cloudflare Access session. It accepts owner progress only after an authorized
JSON response and keeps guest quiz data separate. Requests from the quiz do
not follow Access redirects.

`POST /kanban/api/quiz-progress` accepts a version 1 batch of 1–50 changes.
The Worker validates each tagged change, identifier, date and field, then
stores the entire batch transactionally. A repeated ID with identical content
is acknowledged again; the same ID with different content returns `409`.
Bodies are limited to 64 KiB and changes to 2 KiB. All responses set
`Cache-Control: no-store`.

`GET /kanban/api/quiz-progress?after={sequence}` returns the next 100 changes
in ascending sequence order and a `more` flag. A new browser starts with
`after=0`. If the cursor is ahead of the backend, the response also sets
`reset: true` so the browser discards its confirmed cache and reads from zero.
Changes cover correct-answer credit, Daily
completion and finished scores, practice and recent answers, Māori passes,
revision flag changes, and legacy import baselines. Incomplete rounds,
responses and generated question sets remain in the browser.

Save one line in a private file outside this repository, with
`Authorization: Bearer <token>` using the owner-issued token. Set
`KANBAN_AGENT_HEADER_FILE` to its path. Reuse the request key when retrying a
claim.

```sh
claim_key=$(uuidgen)
curl --silent --show-error --fail-with-body \
  --header @"$KANBAN_AGENT_HEADER_FILE" \
  --header "Idempotency-Key: $claim_key" \
  --request POST 'https://stmiller.me/kanban/agent-api/claim-next'
```

After building with `npm run dry-run`, run `npm run verify:agent` to exercise
the lifecycle with an isolated Miniflare runtime and disposable SQLite
database.

## Stage 4 production activation

Follow the [coordinated production release workflow](#coordinated-production-releases)
when changing both components. Keep controls gated on the API routes they use
so the rest of the board stays usable during a rollout or rollback. The Pages
browser suite tests this against an older Worker response.

1. Set the Worker binding `KANBAN_AGENT_ADMIN_EMAIL` to the administrator's
   verified Cloudflare Access email and deploy the reviewed Worker, preserving
   the existing `BOARD` binding and migration tags. The token registry checks
   that email through the authenticated Worker context. Confirm the signed-in
   administrator can open **Agent tokens**. [Worker identity](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#read-authenticated-user-identity-with-ctxaccess) · [Secret bindings](https://developers.cloudflare.com/workers/configuration/secrets/).
2. Set a public path override for exactly `stmiller.me/kanban/agent-api/*` in
   the existing Access application. A request without a token must receive the
   Worker's `401 invalid_token`. The board and `/kanban/api/*` must still
   redirect unsigned requests to Access. [Cloudflare Access path overrides](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/#make-specific-paths-public).
3. Issue one scoped token per agent from **Agent tokens**. Copy it before
   closing the dialog and store it outside the checkout. Rotate a token by
   issuing a replacement for the same agent ID, updating the agent's private
   header file, and revoking the old token. Verify old-token rejection.
4. Claim the intended live Ready ticket only after the owner asks. Confirm
   that the owner sees the claim and can resume the same ticket after a Blocked
   transition. The agent moves the ticket to Review when its PR is ready. The
   owner merges and the linked ticket moves to Done automatically.

To disable machine access, remove the public path override and the exact
`stmiller.me/kanban/agent-api/*` Worker route. Keep the existing board, owner
API, and Durable Object namespace in place.
