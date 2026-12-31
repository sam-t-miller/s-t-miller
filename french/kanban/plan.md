# Shared Kanban for local agents

## Goal

Build a mobile-friendly board at `https://stmiller.me/kanban/` for creating and ordering development tasks for this repository. The existing personal site and French app stay in place, including `/french/`.

GitHub Pages serves the static Kanban frontend at `/kanban/`. A Rust Cloudflare Worker serves only the API, with a SQLite-backed Durable Object as the source of truth for tickets, workflow status, and ordering. Cloudflare provides DNS/proxying and Access authentication in front of the site; it does not host the frontend. GitHub Issues and Projects are no longer part of the Kanban data path. Local agents use a scoped token to call the Kanban API.

The board does not start agents. When the user asks an agent to take work, the agent claims the top Ready ticket and implements it. This keeps the user in control of when work begins.

## Decisions

- Everyone must sign in to view or edit board data. Protect the canonical board URL with Cloudflare Access; the static frontend must contain no ticket data or secrets because the GitHub Pages origin may be directly accessible.
- Use Cloudflare Access allowlisting for human accounts, managed by the owner. Keep the board's own account system small; no password storage or open self-registration unless a later need justifies it.
- Creating a ticket requires only a title and description.
- New tickets start at the bottom of **Ready**.
- The columns are **To do**, **Ready**, **In progress**, **Blocked**, **Review**, and **Done**. The first column may also be labeled Backlog if that fits better in the UI.
- Dragging a card changes its workflow status and its position in the destination column.
- Moving a ticket into To do puts it at the bottom. Moving a ticket from Blocked back to In progress puts it at the top.
- Agents do not merge pull requests; the user reviews and merges. A merged PR whose description links the ticket moves it from Review to Done automatically using the dedicated `tickets:complete-merged` capability.
- At most five tickets may be In progress concurrently.
- When asked to take the next task, an agent selects the top Ready ticket, claims it, and implements it unless it becomes unsure. If unsure, it stops, moves the ticket to Blocked, and asks the user. Once the user replies, it resumes work on that ticket.
- Up to three agents may work in parallel, each on a different ticket and branch.
- Human browser access uses Cloudflare Access with an owner-managed allowlist. Never ship an admin or agent token in browser code.
- Give each local agent a separate cryptographically random, revocable token. Store only token hashes on the server and token values outside the repository; send them only in an HTTPS `Authorization: Bearer` header.

## Hosting and backend architecture

- Serve Kanban HTML, CSS, JavaScript, and other static assets from GitHub Pages. Do not embed or serve the board frontend in the Worker.
- Keep the browser and API on the same origin: `https://stmiller.me/kanban/` loads the frontend, and `/kanban/api/*` reaches the Rust Worker. Reserve `/kanban/agent-api/*` for the later machine API.
- Use a Cloudflare Workers Free backend written in Rust, with SQLite-backed storage as the source of truth. Rust is the selected implementation language.
- The Workers Free limit is 10 ms of active CPU per ordinary HTTP request; waiting on network and database I/O is excluded. This is a hard ceiling, not a per-request budget target, and Rust does not guarantee that handlers stay below it. Measure representative requests before optimizing for it.
- Use one SQLite-backed Durable Object for this single board. It provides SQLite persistence and serializes mutations for ordering and claims. The lightweight Worker entrypoint and Durable Object have separate CPU limits; measure them separately.
- Cloudflare documents a separate 30-second default CPU limit for Durable Object invocations; a thin Worker router and the Durable Object therefore need separate measurement against their applicable limits. Do not mistake the Free plan's 10 ms limit for a cap on all CPU work in this architecture.
- GitHub hosts source code, pull requests, and the static frontend through GitHub Pages. GitHub Issues and Projects are intentionally out of scope as ticket storage.
- The owner controls `stmiller.me`, manages its DNS zone in Cloudflare, and currently hosts a GitHub Pages site there.
- Human account management: Cloudflare Access is approved for sign-in to all canonical board pages and owner-managed allowlisting. There is no public read access to ticket data. Do not add password storage or open self-registration unless a later need justifies it.
- Agent API requests use their scoped bearer tokens as a separate machine login. Route agent endpoints so they are not blocked by the human Access login, and always validate the agent token in the Worker before allowing access.
- Preserve the GitHub Pages personal site and `/french/`. Review the existing DNS records and GitHub Pages origin behavior, then configure the existing hostname as proxied where required. Route only `/kanban/api/*` to the Worker, adding `/kanban/agent-api/*` when that API is implemented. `/kanban/` and its static assets continue to GitHub Pages; do not add a catch-all `/kanban/*` Worker route.
- Apply Cloudflare Access to the canonical board pages and human API. The API must independently require a validated Access identity, including requests to alternate Worker endpoints. Retain same-origin validation for browser mutations; a separate frontend/API hostname and CORS are not the selected design. Verify identity propagation on the custom-domain route during migration rather than assuming the staging `ctx.access` behavior carries over.
- Treat Cloudflare Free quotas as failure limits: requests/queries can be rejected when daily or storage limits are reached. Define user-visible recovery behavior before deployment.

## Staged implementation

**Current work — 13 December 2026:** Stage 5 deployment review and operations documentation have started. The Stage 4 code is merged; live agent activation and the ticket walkthrough remain open.

### Stage 1 — Verify Cloudflare backend and access

**Complete — 11 December 2026:** see [Stage 1 architecture and verification evidence](stage-1-architecture.md). The Rust Worker is deployed to staging with SQLite storage and Cloudflare Access. Anonymous requests redirect to sign-in, and the owner confirmed a signed-in change persisted after reloading.

- Confirm Cloudflare account and zone access, and verify Rust Worker plus SQLite-backed Durable Object support. The owner confirms `stmiller.me` DNS is managed in Cloudflare.
- Define the SQLite schema, API, migration/backup approach, and quota-exhaustion behavior.
- Configure Cloudflare Access for all human board access, and define separate authorization for local agent API calls. Use per-agent tokens with revocation/rotation and minimal scopes; agents can list Ready tickets, claim one ticket, and update only their claimed ticket. Keep token values out of source, browser bundles, URLs, and logs.
- Define agent operations for listing Ready tickets, atomically claiming the next ticket, and updating an assigned ticket's status.
- Record Cloudflare deployment prerequisites and relevant Free plan limits. No GitHub App or GitHub CLI project scope is required for Kanban tickets.

**Exit criteria:** a minimal Rust Worker is deployed to a staging route and can read/write a SQLite-backed Durable Object; Cloudflare Access successfully gates human access; the architecture note records the schema, API/auth boundaries, deployment prerequisites, backup/restore approach, and quota failure behavior. No full board workflow is required at this gate.

#### Prior GitHub exploration — superseded

- A public user-owned GitHub Project named **French App Kanban** was created and linked to `sam-t-miller/s-t-miller` during the earlier plan. It is no longer part of the Kanban architecture; it remains in GitHub unchanged unless the owner later asks to remove it.
- The local `gh` login remains useful for repository work, but GitHub Issues, GitHub Projects, GitHub App registration, and GitHub project scopes are not requirements for Kanban ticket storage or agent access.

### Stage 2 — Define the shared ticket and ordering model

**Complete — 11 December 2026:** see [Stage 2 ticket, ordering, and claim model](stage-2-ticket-model.md). The specification defines the SQLite schema, six-status transitions, deterministic ordering and insertion, lease expiry and renewal, owner release, atomic claim-next behavior, the five-ticket limit, authorization boundaries, and acceptance scenarios. SQLite remains the sole writable source of truth.

- Define the SQLite ticket schema for title, description, status, stable ID, ordering, creation/update times, and claim/lease metadata.
- Define ordering rules: new tickets at the bottom of Ready; To do moves to the bottom; Blocked → In progress moves to the top.
- Define an atomic `claim-next` operation that avoids duplicate agent claims and enforces the five-ticket In progress limit, including simultaneous requests.
- Give claims a renewable 24-hour lease. Agents renew while working; the owner can release a claim at any time; an expired claim returns to Ready so abandoned work can be reclaimed.
- Define ticket mutation and authorization boundaries for the owner web session and agent tokens.

**Exit criteria:** a written transition/order/claim specification covers the six statuses, tie-breaking and position rules, lease renewal/expiry/release, concurrent claims, and the five-ticket cap; each rule has a concrete acceptance scenario. SQLite is identified as the sole writable source of truth.

### Stage 2a — Migrate the existing POC before continuing

**Complete — 13 December 2026:** PR [#14](https://github.com/sam-t-miller/s-t-miller/pull/14) is merged. GitHub Pages deployment run [49058943523](https://github.com/sam-t-miller/s-t-miller/actions/runs/49058943523) succeeded. The frontend is staged at `/kanban/`, and Worker source accepts only `/kanban/api/*`. Cloudflare Access protects `stmiller.me/kanban/*` and the staging Worker with the existing Cloudflare-account-members Allow policy. The four apex A records resolve to Cloudflare proxy addresses; `www` and mail records remain unchanged. Worker `kanban-stage-1` version `e2664816-9e62-4492-b876-c46ddbfbd11a` is deployed with only the `stmiller.me/kanban/api/*` route. Anonymous requests to the canonical API and board path receive HTTP 302 to Access. The existing SQLite namespace is `kanban-stage-1_Board` (`dd7a7f439e5e467c83a4d455ca7f4790`), with the `kanban-board` object (`c4e1f788d04731698b9e206042636f9f642eac8db6ed8267ce3aec30a57954fd`). Before cutover, the authenticated API returned the existing Ready ticket on 12 December at 05:24 UTC; the owner has now confirmed that ticket loads on the migrated board, can be moved and returned to Ready, and remains after refresh. Cloudflare SQLite history retains 30 days, making that timestamp a recovery target. `/french/` still returns HTTP 200 and `/` remains the pre-existing GitHub Pages 404. The owner confirmed that the same existing ticket appears on a second signed-in client.

- **Complete:** inventory and record the POC, route, Access policy, DNS, Worker version, and pre-cutover recovery target.
- **Complete:** publish the board at `/kanban/` through Pages and route only `/kanban/api/*` to the Worker. The Worker serves no HTML; same-origin checks remain on mutations.
- **Complete:** protect the canonical board path and API with Access. The owner confirmed a signed-in custom-domain read and a move/return that persisted after refresh; anonymous API and board requests redirect to Access.
- **Complete:** preserve the existing `Board` namespace, `kanban-board` object identity, ticket data, and migration history. Do not reset storage to change hosting.
- **Complete:** the owner confirmed the existing Ready ticket is visible from a second signed-in client.
- **Rollback:** for a bad Pages release, revert the Pages deployment commit and let the `main` workflow publish the previous artifact. For an API regression or auth failure, remove the exact `stmiller.me/kanban/api/*` route or roll back the Worker deployment to the last known good version; this fails closed without changing Durable Object data. Keep the Access policy and apex proxy enabled while the board is offline. Never delete the namespace or `kanban-board` object. Use the recorded 12 December PITR target only for data recovery, because restoring it can undo later ticket changes.

**Exit criteria:** the existing board runs from GitHub Pages at `https://stmiller.me/kanban/`, the Worker serves only the API, authentication protects board data on every endpoint, and existing tickets and ordering are preserved. The migrated flow and existing site paths have been verified, and rollback is documented. Only then resume Stage 3.

### Stage 3 — Finish the hosted board after migration

**Complete — 13 December 2026:** PR [#16](https://github.com/sam-t-miller/s-t-miller/pull/16) shipped touch and keyboard reordering, coordinated refresh and save behavior, and error recovery. GitHub Pages deployment run [49061212627](https://github.com/sam-t-miller/s-t-miller/actions/runs/49061212627) succeeded.

Local browser checks against the Rust Worker and SQLite verified creation order, touch reordering, desktop dragging, keyboard editing, second-client refresh, reload persistence, rate-limit recovery, and session expiry handling. A delayed read also left the newer saved state intact.

On the merged site, the signed-in editor moved the existing Ready ticket to To do and back. Both moves persisted after reload. Unauthenticated requests to the live board and ticket API redirected to Cloudflare Access. The owner confirmed the second-device check on the merged release.

- Finish the GitHub Pages `/kanban/` web entry so it works on desktop and phone and links back to `/french/`.
- Add the Rust Worker API and SQLite-backed Durable Object; keep credentials on the server.
- Read ticket status and ordering from SQLite.
- Render the six columns and ticket cards with title, description, and stable ticket ID.
- Add a create-ticket dialog with required title and description fields.
- Support drag-and-drop between and within columns. Persist status and position atomically; show pending, success, and recoverable failure states.
- Refresh/poll so other devices see changes without creating duplicate records.
- Keep agent tokens out of browser code. Use Cloudflare Access for human board access and handle expired sessions, rate limits, network errors, and authorization errors clearly.

**Exit criteria:** a signed-in owner can create, edit, reorder, and move tickets; ticket contents and order persist after reload and match on a second device; a user without Access cannot read the board.

### Stage 4 — Add the local-agent workflow

**In progress — 13 December 2026:** [PR #17](https://github.com/sam-t-miller/s-t-miller/pull/17) is merged. The Worker and board implement scoped token issuance and rotation, atomic claims, renewals, owner release, and the Blocked-to-Review workflow. Local lifecycle checks cover concurrent claims, the three-ticket cap, lease expiry, and authorization. Production configuration and a live ticket walkthrough remain open.

- Begin only after the Stage 2a migration and Stage 3 board gate are complete. Add the narrow `/kanban/agent-api/*` Worker route and machine authentication without changing frontend hosting.
- Add repository agent instructions pointing to this plan and describing how to use the Kanban API with an agent token.
- On an explicit request to take the next task, atomically claim the top Ready ticket, unless five tickets are already In progress.
- Work in an isolated branch/worktree and reference the Kanban ticket ID in the pull request.
- On uncertainty, stop, move the ticket to Blocked, and ask the user a focused question. Keep the claim through Blocked and Review. After the user replies or gives review feedback, the agent resumes its own still-claimed ticket to In progress through the agent API, subject to the five-ticket limit, then renews its existing lease before continuing work. The user does not need to open the board to resume the agent.
- Move work to Review when the PR is ready. Leave merging and closing to the user; a merged PR moves its linked ticket from Review to Done automatically.
- Never auto-start an agent just because a ticket is created or moved to Ready.

**Exit criteria:** an agent can claim the correct top ticket, concurrent agents do not exceed three active tasks or duplicate a claim, and ticket status remains accurate through PR review and merge.

### Stage 5 — Finalize production deployment and operations

**Started — 13 December 2026:** see the [production operations runbook](stage-5-production-operations.md) for deployment, Access, credentials, recovery, and verification. Anonymous desktop and mobile requests reach Access for the board and both APIs. The agent API still needs to return the Worker's token challenge, and signed-in desktop and phone verification remains open.

- Finalize the deployment setup established during Stage 2a: GitHub Pages serves `/kanban/` and its assets; narrow Cloudflare Worker routes serve `/kanban/api/*` and `/kanban/agent-api/*`. Review route and Access policies after enabling agents, preserving the personal site, `/french/`, and custom-domain configuration.
- Document Cloudflare secrets, owner login, and per-agent token issuance/rotation without committing credentials.
- Confirm the board route and API resolve under `stmiller.me/kanban/` on desktop and mobile.

**Exit criteria:** GitHub Pages serves the frontend at `/kanban/`, Cloudflare serves the authenticated browser and agent APIs, and deployment, credentials, and recovery procedures are documented. The personal site and `/french/` remain available.

### Stage 6 — Verify end-to-end behavior

- Check ticket creation and initial Ready-at-bottom ordering.
- Check drag-and-drop status and order, including To do at bottom and Blocked-to-In progress at top.
- Change status from an authenticated browser and an agent API call; confirm other clients see the update.
- Check top-of-Ready selection, claim conflicts, and the five-in-progress cap.
- Check the Blocked → user guidance → resumed work flow and Review → user merge → Done flow.
- Test login persistence, sign-out, expired/revoked access, offline/network errors, and mobile layout.
- Measure ordinary Worker router and Durable Object CPU time separately; verify the router stays below the Free plan limit with margin and the object remains within its applicable limit. Test clear failure handling for exhausted request/database quotas.
- Run the repository's existing type-check, unit suite, browser checks, and production build before publishing.

## Not in scope

- Automatically starting or scheduling agents when an issue is created or marked Ready.
- Letting agents merge pull requests or deploy the site.
- GitHub Issues and Projects as ticket storage or workflow state.
- Storing a second writable copy of tickets outside SQLite.
