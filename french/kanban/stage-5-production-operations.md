# Kanban production operations

## Current deployment

On 13 December 2026, GitHub Pages published the [Stage 4 merge](https://github.com/sam-t-miller/s-t-miller/pull/17) in [Pages run 49066186509](https://github.com/sam-t-miller/s-t-miller/actions/runs/49066186509). Anonymous HTTPS checks returned the same results with desktop and mobile user agents.

| Canonical path | Observed | Expected after activation |
| --- | --- | --- |
| `/` | Existing GitHub Pages 404 | Existing GitHub Pages 404 |
| `/french/` | 200 | 200 |
| `/kanban/` | 302 to Cloudflare Access | 302 to Access without a session, board HTML after sign-in |
| `/kanban/api/tickets` | 302 to Cloudflare Access | 302 to Access without a session, 200 JSON after sign-in |
| `/kanban/agent-api/ready` | 302 to Cloudflare Access | Worker 401 `invalid_token` without a token, 200 JSON with a token granted `tickets:read-ready` |

Worker version `acf0675b-48c6-4ee7-8fc9-ca7b3aa1742c` was subsequently deployed on
13 December 2026. The signed-in desktop token form loaded. Machine access, the
live ticket walkthrough, and the signed-in phone check remain open.

## Release and Access configuration

1. Configure the [coordinated release credential](worker/README.md#coordinated-production-releases)
   before merging the workflow. The [Pages workflow](../../.github/workflows/pages.yml)
   builds both components from the intended commit on `main`. It verifies that
   the tested Worker version serves 100% of traffic before publishing Pages.
2. Record the Pages run, Worker version, and deployment time. The Pages artifact
   includes `CNAME`, `/french/`, and `/kanban/`. Keep the existing GitHub Pages
   domain and Cloudflare DNS and proxy settings. Preserve the `kanban-stage-1`
   Worker, `BOARD` binding, `Board` SQLite namespace, `kanban-board` object, and
   migration tags.
3. In Workers & Pages, verify that the only custom-domain routes on the
   Worker are `stmiller.me/kanban/api/*` and
   `stmiller.me/kanban/agent-api/*`. Pages serves the board. Keep Access
   protection on the staging `workers.dev` hostname and keep preview URLs
   disabled.
4. In Zero Trust, open **Access controls → Applications → Kanban board and API**.
   Check that the existing Allow policy protects `stmiller.me/kanban/*`,
   including the human API. Once the token-checking Worker is deployed on the
   agent route, open **Destinations → Public path overrides → Manage public
   paths**, add `/kanban/agent-api/*` for `stmiller.me`, then apply and save.
   Worker bearer authorization protects the agent API on that path.
   [Cloudflare Access path overrides](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/#make-specific-paths-public)
5. Recheck the anonymous routes above before using credentials. If the agent
   endpoint redirects to Access, check the saved override. If it returns a
   Pages response, check the Worker route. If a board or browser API request
   returns data without sign-in, restore Access protection before proceeding.

## Owner login and agent credentials

- Sign in at [the canonical board](https://stmiller.me/kanban/) with an identity
  allowed by the `Kanban board and API` Access application. The owner uses the
  same verified email configured as `KANBAN_AGENT_ADMIN_EMAIL` in the Worker's
  **Settings → Variables and Secrets**. Keep the binding value in Cloudflare
  and confirm **Agent tokens** opens when signed in as that account.
  [Worker secret bindings](https://developers.cloudflare.com/workers/configuration/secrets/)
- In **Agent tokens**, issue a token for a stable agent ID with only the scopes
  it needs. The repository claim workflow uses all four scopes in the
  [agent API contract](worker/README.md#stage-4-agent-api). Save the token
  when it appears in the dialog. The database stores its hash.
- Store the `Authorization: Bearer` header in an owner-readable file outside
  the checkout with mode `0600`, and set `KANBAN_AGENT_HEADER_FILE` to the file
  path. Keep raw tokens, header files, and Access assertions out of Git,
  browser assets, URLs, chat, shell tracing, and logs.
- To rotate a token, issue a replacement for the same agent ID with the needed
  scopes. Update the private header file, check the new token, revoke the old
  token in **Agent tokens**, then verify the old token returns 401 and remove
  its local copy. For a suspected leak, revoke the exposed token immediately.
  If the agent has a live claim, check whether it should be released from the board.

Use this request to test a token granted `tickets:read-ready` without claiming a
ticket or printing the ticket list. Omit the header option for the anonymous
check and inspect the error code `invalid_token` if the status is 401.

```sh
curl -q --silent --show-error --proto '=https' \
  --header @"$KANBAN_AGENT_HEADER_FILE" \
  --output /dev/null --write-out '%{http_code}\n' \
  'https://stmiller.me/kanban/agent-api/ready'
```

## Production acceptance

- Open the board on a signed-in desktop browser and a signed-in phone. Confirm
  both load the same tickets after refresh, the human API returns 200, and the
  board links back to `/french/`. Confirm the administrator can open **Agent
  tokens** and an unauthorized browser receives no ticket data.
- Confirm the agent endpoint returns 401 without a token and 200 with an
  issued token granted `tickets:read-ready`. Follow the
  [Stage 4 walkthrough](worker/README.md#stage-4-production-activation) for a
  live claim only after the owner asks to start work on the intended Ready
  ticket.
- Record the Pages run, Worker version, date, devices, and outcomes. Keep
  credentials and ticket contents out of deployment evidence.

## Pull request previews

Successful PR builds get a [Cloudflare Worker Preview](https://developers.cloudflare.com/workers/previews/)
named `pr-<number>` under the `s-t-miller-pr` Worker. The PR comment links to
`/french/` and `/kanban/` on the same preview hostname. The Kanban frontend
calls the Rust Worker at `/kanban/api/` on that hostname. Its SQLite Durable
Object starts empty and persists across pushes to that PR. Each PR has its
own namespace. Use disposable test data and preview-issued agent tokens here.

The GitHub Pages workflow builds PR code without Cloudflare credentials.
`pr-previews.yml` fetches that run's site and Worker artifacts and verifies
the PR and its head against GitHub before deploying. The deployment job
loads Wrangler and its config from trusted code on the default branch and
uploads the PR modules without bundling or executing them on the runner.
Merge or close deletes the entire preview, including its deployments and
Kanban database. A daily sweep retries cleanup for any closed PR it missed.
Run **PR preview deployments** manually from `main` to sweep immediately.

### One-time setup

1. In Workers & Pages, use the `s-t-miller-pr` Worker as the preview parent.
   Enable its `workers.dev` preview URLs. Set up
   [Cloudflare Access for that Worker's previews](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#protect-one-worker)
   with the reviewer allowlist. Record its application audience tag and the
   team name from `<team>.cloudflareaccess.com`. Existing production Access
   policies do not grant access to this preview hostname.
2. In GitHub, set up the `pr-previews` Actions environment with deployments
   restricted to the `main` branch. Add the environment secret
   `CLOUDFLARE_PREVIEW_API_TOKEN` using a dedicated Cloudflare Workers write
   token. Scope the token to the preview Worker if available. Add these
   environment variables:

   | Variable | Value |
   | --- | --- |
   | `CLOUDFLARE_PREVIEW_ACCOUNT_ID` | Cloudflare account ID |
   | `PREVIEW_ACCESS_TEAM` | Cloudflare Access team name |
   | `PREVIEW_ACCESS_AUD` | Preview Access application's audience tag |
   | `PREVIEW_KANBAN_ADMIN_EMAIL` | Signed-in email that may manage preview agent tokens |

The preview entry point validates the Access JWT for browser API requests
because Workers with Static Assets do not receive `ctx.access`. For CLI
tests, use a preview-issued bearer token and satisfy any Access policy for
the preview endpoint. Keep production agent tokens on the canonical API.

### Adding another app

Build and stage its frontend under a new path in the Pages workflow. For a
backend, add its handler to the preview Worker entry point and its API path
to `run_worker_first` in the deployment script. Use relative API URLs in the
browser. Add any new bindings to the trusted preview configuration. Local
Durable Object classes get a namespace per preview. External resources such
as D1, KV, and R2 need their own preview provisioning and teardown before a
preview can bind to them.

After the workflow lands on `main`, open a PR and check both comment links.
Create a ticket in that PR's Kanban and confirm it stays in that preview
after another push. Close the PR and confirm its Preview disappears from
Cloudflare and its URLs stop serving traffic.

## Rollback and data recovery

- **Coordinated release.** Revert the bad release through the usual PR
  workflow. Verify the replacement Worker before confirming the replacement
  Pages artifact is live.
- **Emergency Worker or routing recovery.** If an immediate rollback is
  needed, restore a Worker version compatible with the Pages board already
  live and recheck routes and Access. To disable machine access quickly,
  remove the agent public path override and the exact agent Worker route.
  If the browser API must be taken offline, remove its exact Worker route and
  keep board Access protection and apex proxying enabled. Retain the existing
  Durable Object and migration history. [Cloudflare Worker rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)
- **Backup.** The owner can export the existing object using Cloudflare's
  `cf` CLI with `durable-objects export --worker kanban-stage-1 --class Board
  --name kanban-board --output <private-file>`. Use a private, encrypted
  location outside the checkout. The database contains ticket descriptions,
  claim state, and agent token hashes. [Cloudflare SQLite export](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#export-a-sqlite-database)
- **Point-in-time recovery.** Use SQLite PITR for confirmed data loss within
  the 30-day history window. Rehearse on a separate hosted staging object
  first. Production recovery requires owner approval and an operator path to
  the object's storage API. Pause user and agent writes, export the current
  data, and choose the last known good timestamp. Resolve it with
  `getBookmarkForTime`, schedule recovery with
  `onNextSessionRestoreBookmark`, and retain the returned undo bookmark before
  restarting the object. Verify ticket IDs, order, leases, and token revocations
  before resuming access. A restore can undo a revocation, so reconcile
  credential changes made since the recovery point while the agent route is
  disabled. The staging restore rehearsal is pending.
  [Cloudflare SQLite point-in-time recovery](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#pitr-point-in-time-recovery-api)
