# Kanban workflow

Follow the [Kanban plan](french/kanban/plan.md) and [API contract](french/kanban/worker/README.md#stage-4-agent-api).

- Take Kanban work only when the user asks. Use `POST /kanban/agent-api/claim-next` with a fresh `Idempotency-Key`. If the response is lost, retry with the same key. Stop on `empty` or `capacity` and report the result.
- Work on the returned ticket in an isolated branch or worktree. Keep the ticket ID for the pull request. Renew the lease while working and stop if renewal reports `not_claimed`.
- When you need guidance, move the ticket to Blocked and ask a focused question. After the user replies, resume your own claimed ticket to In progress through the agent API, then confirm that lease renewal succeeds on the same ticket before continuing. Do not require the user to open Kanban or use **Resume agent**. The owner controls remain available for manual recovery.
- Reference the ticket ID in the pull request. Move the ticket to Review when the PR is ready and share the link with the user. The user merges the PR and moves the ticket to Done after accepting the work.
- Use the owner-issued scoped token only on the canonical HTTPS agent API. Keep it in a private authorization header file outside this repository. Never print or commit the token and never include the header file contents in a command, URL, or log.

# Quiz integration

Include every new quiz in **Random all** and in **Random** for each group it belongs to, including quizzes with their own page or custom controls. Test that it appears in the right groups, stays out of unrelated groups, and works through scoring and navigation in a mixed round.
