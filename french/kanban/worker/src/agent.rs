use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use worker::{Env, Error, Headers, Method, Request, RequestInit, Response, Result};

use super::{
    api_error, forward_to_board, is_ticket_id, no_store, now_ms, read_small_json, valid_pr_url, Board, IdRow,
    PositionRow, Ticket,
};

const TOKEN_DIGEST_HEADER: &str = "X-Kanban-Token-Digest";
const IDEMPOTENCY_HEADER: &str = "Idempotency-Key";
const STATUS_HEADER: &str = "X-Kanban-Target-Status";
const PR_URL_HEADER: &str = "X-Kanban-PR-URL";
pub(super) const LEASE_MS: i64 = 24 * 60 * 60 * 1000;
const REPLAY_WINDOW_MS: i64 = 2 * LEASE_MS;
pub(super) const SCOPES: [&str; 5] = [
    "tickets:claim",
    "tickets:read-ready",
    "tickets:renew-claimed",
    "tickets:update-claimed",
    "tickets:complete-merged",
];

enum Operation {
    ListReady,
    ClaimNext,
    Renew(String),
    UpdateStatus(String),
    CompleteMerged(String),
}

impl Operation {
    fn parse(method: Method, path: &str) -> Option<Self> {
        match (method.clone(), path) {
            (Method::Get, "ready") => return Some(Self::ListReady),
            (Method::Post, "claim-next") => return Some(Self::ClaimNext),
            _ => {}
        }
        let (id, action) = path.strip_prefix("tickets/")?.split_once('/')?;
        if !is_ticket_id(id) {
            return None;
        }
        match (method, action) {
            (Method::Post, "lease") => Some(Self::Renew(id.to_string())),
            (Method::Post, "complete-merged") => Some(Self::CompleteMerged(id.to_string())),
            (Method::Patch, "status") => Some(Self::UpdateStatus(id.to_string())),
            _ => None,
        }
    }

    fn scope(&self) -> &'static str {
        match self {
            Self::ListReady => "tickets:read-ready",
            Self::ClaimNext => "tickets:claim",
            Self::Renew(_) => "tickets:renew-claimed",
            Self::UpdateStatus(_) => "tickets:update-claimed",
            Self::CompleteMerged(_) => "tickets:complete-merged",
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct StatusUpdate {
    status: AgentStatus,
    #[serde(default)]
    pr_url: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum AgentStatus {
    Blocked,
    Review,
    InProgress,
}

impl AgentStatus {
    fn as_str(&self) -> &'static str {
        match self {
            Self::Blocked => "blocked",
            Self::Review => "review",
            Self::InProgress => "in_progress",
        }
    }
}

pub(super) async fn route(
    mut request: Request,
    env: &Env,
    path: &str,
    preview: bool,
    request_id: &str,
) -> Result<Response> {
    if !preview && request.url()?.origin().ascii_serialization() != "https://stmiller.me" {
        return api_error(404, "not_found", "Agent API route not found.");
    }
    let Some(operation) = Operation::parse(request.method(), path) else {
        return api_error(404, "not_found", "Agent API route not found.");
    };

    let authorization = request.headers().get("Authorization")?;
    let Some(token) = authorization.as_deref().and_then(bearer_token) else {
        return invalid_token();
    };
    let headers = Headers::new();
    headers.set(TOKEN_DIGEST_HEADER, &token_digest(token))?;
    headers.set("X-Kanban-Request-Id", request_id)?;
    if let Some(key) = request
        .headers()
        .get(IDEMPOTENCY_HEADER)?
        .filter(|key| valid_key(key))
    {
        headers.set(IDEMPOTENCY_HEADER, &key)?;
    }
    if matches!(operation, Operation::UpdateStatus(_)) {
        if let Some(input) = read_small_json::<StatusUpdate>(&mut request).await? {
            if input.pr_url.as_ref().is_some_and(|url| !valid_pr_url(url.trim())) {
                return api_error(400, "invalid_ticket", "Pull request URLs must point to a GitHub pull request.");
            }
            if input.pr_url.is_some() && !matches!(&input.status, AgentStatus::Review) {
                return api_error(400, "invalid_ticket", "A pull request URL can only be supplied when moving a ticket to Review.");
            }
            headers.set(STATUS_HEADER, input.status.as_str())?;
            if let Some(url) = input.pr_url {
                headers.set(PR_URL_HEADER, url.trim())?;
            }
        }
    }

    let mut init = RequestInit::new();
    init.with_method(request.method());
    init.with_headers(headers);
    forward_to_board(env, &format!("/agent/{path}"), &init, request_id).await
}

pub(super) fn token_digest(token: &str) -> String {
    format!("{:x}", Sha256::digest(token.as_bytes()))
}

fn bearer_token(authorization: &str) -> Option<&str> {
    let (scheme, token) = authorization.split_once(' ')?;
    (scheme.eq_ignore_ascii_case("Bearer")
        && token.len() == 64
        && token.bytes().all(|b| b.is_ascii_hexdigit()))
    .then_some(token)
}

fn valid_key(key: &str) -> bool {
    !key.is_empty()
        && key.len() <= 128
        && key
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
}

fn invalid_token() -> Result<Response> {
    let mut response = api_error(
        401,
        "invalid_token",
        "A valid agent bearer token is required.",
    )?;
    response.headers_mut().set("WWW-Authenticate", "Bearer")?;
    Ok(response)
}

#[derive(Deserialize)]
struct AgentToken {
    agent_id: String,
    scopes: String,
}

#[derive(Serialize)]
#[serde(tag = "result", rename_all = "snake_case")]
enum ClaimResult {
    Claimed { ticket: Ticket },
    Empty,
    Capacity,
}

#[derive(Deserialize)]
struct RecordedClaim {
    response_json: String,
}

impl Board {
    pub(super) fn agent_request(&self, request: &Request, path: &str) -> Result<Response> {
        let Some(operation) = Operation::parse(request.method(), path) else {
            return api_error(404, "not_found", "Agent API route not found.");
        };
        let Some(digest) = request.headers().get(TOKEN_DIGEST_HEADER)? else {
            return invalid_token();
        };
        let key = request.headers().get(IDEMPOTENCY_HEADER)?;
        let destination = request.headers().get(STATUS_HEADER)?;
        let pr_url = request.headers().get(PR_URL_HEADER)?;

        self.transaction_sync(move |board| {
            // Resolve credentials and scope inside the same transaction as the operation.
            // The binding receives only the digest computed by the outer Worker.
            let Some(agent) = board.active_agent_token(&digest)? else {
                return invalid_token();
            };
            if !agent.scopes.split_ascii_whitespace().any(|scope| scope == operation.scope()) {
                return api_error(403, "insufficient_scope", "This token cannot perform that operation.");
            }

            let now = now_ms();
            board.expire_claims(now)?;
            match operation {
                Operation::ListReady => board.list_ready(),
                Operation::ClaimNext => {
                    let Some(key) = key else {
                        return api_error(400, "invalid_idempotency_key", "Supply an Idempotency-Key containing 1–128 letters, digits, hyphens or underscores.");
                    };
                    board.claim_next(&agent.agent_id, &digest, &key, now)
                }
                Operation::Renew(id) => board.renew_lease(&agent.agent_id, &id, now),
                Operation::CompleteMerged(id) => board.complete_merged(&id, now),
                Operation::UpdateStatus(id) => {
                    match destination.as_deref() {
                        Some(status @ ("blocked" | "review")) => {
                            board.finish_claim(&agent.agent_id, &id, status, pr_url.as_deref(), now)
                        }
                        Some("in_progress") if pr_url.is_none() => {
                            board.resume_agent_claim(&agent.agent_id, &id, now)
                        }
                        _ => api_error(
                            400,
                            "invalid_status",
                            "Send a status of blocked, review, or in_progress.",
                        ),
                    }
                }
            }
        })
    }

    fn active_agent_token(&self, digest: &str) -> Result<Option<AgentToken>> {
        let mut rows = self.sql.exec(
            "SELECT agent_id, scopes FROM agent_tokens WHERE token_hash=unhex(?) AND revoked_at IS NULL",
            Some(vec![digest.into()]),
        )?.to_array()?;
        Ok(rows.pop())
    }

    fn list_ready(&self) -> Result<Response> {
        let tickets: Vec<Ticket> = self.sql.exec(
            "SELECT id, title, description, status, position, created_at, updated_at, claimed_by, claim_expires_at
             FROM tickets WHERE status='ready' ORDER BY position, id",
            None,
        )?.to_array()?;
        no_store(Response::from_json(&tickets)?)
    }

    fn claim_next(&self, agent_id: &str, digest: &str, key: &str, now: i64) -> Result<Response> {
        let principal = format!("agent-claim:{digest}");
        let oldest_valid = now - REPLAY_WINDOW_MS;
        if let Some(replay) = self.claim_replay(&principal, key, oldest_valid)? {
            return no_store(Response::from_json(&replay)?);
        }

        let result = self.take_ready_ticket(agent_id, now)?;
        let response = serde_json::to_value(result)?;
        self.sql.exec(
            "INSERT INTO request_idempotency(principal, key, response_json, created_at) VALUES (?, ?, ?, ?)
             ON CONFLICT(principal, key) DO UPDATE SET response_json=excluded.response_json, created_at=excluded.created_at",
            Some(vec![principal.into(), key.into(), response.to_string().into(), now.into()]),
        )?;
        self.sql.exec(
            "DELETE FROM request_idempotency WHERE rowid IN
             (SELECT rowid FROM request_idempotency WHERE created_at < ? ORDER BY created_at LIMIT 32)",
            Some(vec![oldest_valid.into()]),
        )?;
        no_store(Response::from_json(&response)?)
    }

    fn claim_replay(
        &self,
        principal: &str,
        key: &str,
        oldest_valid: i64,
    ) -> Result<Option<serde_json::Value>> {
        let rows: Vec<RecordedClaim> = self.sql.exec(
            "SELECT response_json FROM request_idempotency WHERE principal=? AND key=? AND created_at>=?",
            Some(vec![principal.into(), key.into(), oldest_valid.into()]),
        )?.to_array()?;
        rows.first()
            .map(|row| serde_json::from_str(&row.response_json))
            .transpose()
            .map_err(Error::from)
    }

    fn take_ready_ticket(&self, agent_id: &str, now: i64) -> Result<ClaimResult> {
        if self.in_progress_is_full()? {
            return Ok(ClaimResult::Capacity);
        }
        let mut rows: Vec<IdRow> = self
            .sql
            .exec(
                "SELECT id FROM tickets WHERE status='ready' ORDER BY position,id LIMIT 1",
                None,
            )?
            .to_array()?;
        let Some(row) = rows.pop() else {
            return Ok(ClaimResult::Empty);
        };
        let position = self.next_position("in_progress")?;
        let ticket = self.assign_claim(&row.id, agent_id, position, now)?;
        Ok(ClaimResult::Claimed { ticket })
    }

    pub(super) fn assign_claim(
        &self,
        id: &str,
        agent_id: &str,
        position: i64,
        now: i64,
    ) -> Result<Ticket> {
        self.sql.exec(
            "UPDATE tickets SET status='in_progress', position=?, claimed_by=?, claim_expires_at=?, updated_at=?, resume_agent_id=NULL WHERE id=?",
            Some(vec![position.into(), agent_id.into(), (now + LEASE_MS).into(), now.into(), id.into()]),
        )?;
        self.load_ticket(id)?
            .ok_or_else(|| Error::RustError("Claimed ticket could not be read".into()))
    }

    fn owns_claim(&self, agent_id: &str, id: &str) -> Result<bool> {
        Ok(self
            .load_ticket(id)?
            .is_some_and(|ticket| ticket.claimed_by.as_deref() == Some(agent_id)))
    }

    fn renew_lease(&self, agent_id: &str, id: &str, now: i64) -> Result<Response> {
        if !self.owns_claim(agent_id, id)? {
            return api_error(
                409,
                "not_claimed",
                "This agent has no active claim for the ticket.",
            );
        }
        self.sql.exec(
            "UPDATE tickets SET claim_expires_at=?, updated_at=? WHERE id=?",
            Some(vec![(now + LEASE_MS).into(), now.into(), id.into()]),
        )?;
        no_store(self.ticket_response(id, 200)?)
    }

    fn finish_claim(&self, agent_id: &str, id: &str, status: &str, pr_url: Option<&str>, now: i64) -> Result<Response> {
        if !self.owns_claim(agent_id, id)? {
            return api_error(
                409,
                "not_claimed",
                "This agent has no active claim for the ticket.",
            );
        }
        let position = self.next_position(status)?;
        if let Some(pr_url) = pr_url {
            self.sql.exec(
                "UPDATE tickets SET status=?, position=?, updated_at=?, resume_agent_id=NULL, pr_url=? WHERE id=?",
                Some(vec![status.into(), position.into(), now.into(), pr_url.into(), id.into()]),
            )?;
        } else {
            self.sql.exec(
                "UPDATE tickets SET status=?, position=?, updated_at=?, resume_agent_id=NULL WHERE id=?",
                Some(vec![status.into(), position.into(), now.into(), id.into()]),
            )?;
        }
        no_store(self.ticket_response(id, 200)?)
    }

    fn resume_agent_claim(&self, agent_id: &str, id: &str, now: i64) -> Result<Response> {
        let Some(ticket) = self.load_ticket(id)? else {
            return api_error(404, "ticket_not_found", "That task no longer exists.");
        };
        if ticket.claimed_by.as_deref() != Some(agent_id) {
            return api_error(
                409,
                "not_claimed",
                "This agent has no active claim for the ticket.",
            );
        }
        if !matches!(ticket.status.as_str(), "blocked" | "review") {
            return api_error(
                409,
                "not_resumable",
                "Only a Blocked or Review ticket can be resumed.",
            );
        }
        if self.in_progress_is_full()? {
            return api_error(409, "capacity", "Five tasks are already in progress.");
        }
        let rows: Vec<PositionRow> = self.sql.exec(
            "SELECT COALESCE(MIN(position) - 1, 0) AS position FROM tickets WHERE status='in_progress'",
            None,
        )?.to_array()?;
        let position = rows.first().map(|row| row.position).unwrap_or(0);
        self.sql.exec(
            "UPDATE tickets SET status='in_progress', position=?, updated_at=?, resume_agent_id=NULL WHERE id=? AND status IN ('blocked','review') AND claimed_by=?",
            Some(vec![position.into(), now.into(), id.into(), agent_id.into()]),
        )?;
        no_store(self.ticket_response(id, 200)?)
    }

    fn complete_merged(&self, id: &str, now: i64) -> Result<Response> {
        let Some(ticket) = self.load_ticket(id)? else {
            return api_error(404, "ticket_not_found", "That task no longer exists.");
        };
        if ticket.status == "done" {
            return no_store(Response::from_json(&ticket)?);
        }
        if ticket.status != "review" {
            return api_error(409, "not_in_review", "Only a ticket in Review can be completed after a merged pull request.");
        }
        let position = self.next_position("done")?;
        self.sql.exec(
            "UPDATE tickets SET status='done', position=?, updated_at=?, claimed_by=NULL, claim_expires_at=NULL, resume_agent_id=NULL WHERE id=? AND status='review'",
            Some(vec![position.into(), now.into(), id.into()]),
        )?;
        no_store(self.ticket_response(id, 200)?)
    }
}
