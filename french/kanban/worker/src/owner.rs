use js_sys::{Function, Promise, Reflect, Uint8Array};
use serde::{Deserialize, Serialize};
use wasm_bindgen::{JsCast, JsValue};
use wasm_bindgen_futures::JsFuture;
use worker::{Context, Env, Method, Request, Response, Result};

use super::agent::{token_digest, SCOPES};
use super::{api_error, is_ticket_id, no_store, now_ms, read_small_json, Board, PositionRow};

enum Operation<'a> {
    ListTokens,
    IssueToken,
    RevokeToken(&'a str),
    Release(&'a str),
    Resume(&'a str),
}

impl<'a> Operation<'a> {
    fn parse(method: Method, path: &'a str) -> Option<Self> {
        match (method, path) {
            (Method::Get, "agent-tokens") => Some(Self::ListTokens),
            (Method::Post, "agent-tokens") => Some(Self::IssueToken),
            (Method::Post, path) => {
                if let Some(digest) = path
                    .strip_prefix("agent-tokens/")
                    .and_then(|value| value.strip_suffix("/revoke"))
                {
                    return (digest.len() == 64
                        && digest.bytes().all(|byte| byte.is_ascii_hexdigit()))
                    .then_some(Self::RevokeToken(digest));
                }
                let (id, action) = path.strip_prefix("tickets/")?.split_once('/')?;
                if !is_ticket_id(id) {
                    return None;
                }
                match action {
                    "release" => Some(Self::Release(id)),
                    "resume" => Some(Self::Resume(id)),
                    _ => None,
                }
            }
            _ => None,
        }
    }
}

pub(super) fn is_route(method: Method, path: &str) -> bool {
    Operation::parse(method, path).is_some()
}

pub(super) async fn is_admin(env: &Env, ctx: &Context) -> Result<bool> {
    let Ok(email) = env.var("KANBAN_AGENT_ADMIN_EMAIL") else {
        return Ok(false);
    };
    let email = email.to_string();
    if email.trim().is_empty() {
        return Ok(false);
    }

    let access = Reflect::get(ctx.as_ref().as_ref(), &JsValue::from_str("access"))?;
    let get_identity = Reflect::get(&access, &JsValue::from_str("getIdentity"))?;
    let Ok(get_identity) = get_identity.dyn_into::<Function>() else {
        return Ok(false);
    };
    let promise = get_identity.call0(&access)?.dyn_into::<Promise>()?;
    let identity = JsFuture::from(promise).await?;
    if !identity.is_object() {
        return Ok(false);
    }
    let actual = Reflect::get(&identity, &JsValue::from_str("email"))?.as_string();
    Ok(actual.is_some_and(|address| address.eq_ignore_ascii_case(email.trim())))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct IssueToken {
    agent_id: String,
    scopes: Vec<String>,
}

#[derive(Serialize, Deserialize)]
struct TokenSummary {
    token_id: String,
    agent_id: String,
    scopes: String,
    created_at: i64,
    revoked_at: Option<i64>,
}

#[derive(Serialize)]
struct IssuedToken {
    #[serde(flatten)]
    summary: TokenSummary,
    token: String,
}

fn new_token() -> Result<String> {
    let crypto = Reflect::get(&js_sys::global(), &JsValue::from_str("crypto"))?;
    let random =
        Reflect::get(&crypto, &JsValue::from_str("getRandomValues"))?.dyn_into::<Function>()?;
    let bytes = Uint8Array::new_with_length(32);
    random.call1(&crypto, bytes.as_ref())?;
    Ok(bytes
        .to_vec()
        .into_iter()
        .map(|byte| format!("{byte:02x}"))
        .collect())
}

impl Board {
    pub(super) async fn owner_request(
        &self,
        request: &mut Request,
        path: &str,
    ) -> Result<Response> {
        match Operation::parse(request.method(), path) {
            Some(Operation::ListTokens) => self.list_tokens(),
            Some(Operation::IssueToken) => {
                let Some(input) = read_small_json(request).await? else {
                    return api_error(
                        400,
                        "invalid_token_request",
                        "Provide an agent ID and at least one supported scope.",
                    );
                };
                self.issue_token(input)
            }
            Some(Operation::RevokeToken(token_id)) => self.revoke_token(token_id),
            Some(Operation::Release(id)) => {
                let id = id.to_string();
                self.transaction_sync(move |board| board.release_claim(&id, now_ms()))
            }
            Some(Operation::Resume(id)) => {
                let id = id.to_string();
                self.transaction_sync(move |board| board.resume_claim(&id, now_ms()))
            }
            None => api_error(404, "not_found", "Owner API route not found."),
        }
    }

    fn list_tokens(&self) -> Result<Response> {
        let tokens: Vec<TokenSummary> = self.sql.exec(
            "SELECT lower(hex(token_hash)) AS token_id, agent_id, scopes, created_at, revoked_at
             FROM agent_tokens ORDER BY created_at DESC, token_id",
            None,
        )?.to_array()?;
        no_store(Response::from_json(&tokens)?)
    }

    fn issue_token(&self, input: IssueToken) -> Result<Response> {
        let agent_id = input.agent_id.trim();
        if agent_id.is_empty()
            || agent_id.len() > 64
            || !agent_id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
            || input.scopes.is_empty()
            || input
                .scopes
                .iter()
                .any(|scope| !SCOPES.contains(&scope.as_str()))
        {
            return api_error(
                400,
                "invalid_token_request",
                "Provide an agent ID and at least one supported scope.",
            );
        }
        let mut scopes = input.scopes;
        scopes.sort_unstable();
        scopes.dedup();
        let token = new_token()?;
        let summary = TokenSummary {
            token_id: token_digest(&token),
            agent_id: agent_id.to_string(),
            scopes: scopes.join(" "),
            created_at: now_ms(),
            revoked_at: None,
        };
        self.sql.exec(
            "INSERT INTO agent_tokens(token_hash, agent_id, scopes, created_at) VALUES(unhex(?), ?, ?, ?)",
            Some(vec![summary.token_id.as_str().into(), summary.agent_id.as_str().into(), summary.scopes.as_str().into(), summary.created_at.into()]),
        )?;
        no_store(Response::from_json(&IssuedToken { summary, token })?.with_status(201))
    }

    fn revoke_token(&self, token_id: &str) -> Result<Response> {
        let mut tokens: Vec<TokenSummary> = self.sql.exec(
            "UPDATE agent_tokens SET revoked_at=COALESCE(revoked_at, ?) WHERE token_hash=unhex(?)
             RETURNING lower(hex(token_hash)) AS token_id, agent_id, scopes, created_at, revoked_at",
            Some(vec![now_ms().into(), token_id.into()]),
        )?.to_array()?;
        match tokens.pop() {
            Some(token) => no_store(Response::from_json(&token)?),
            None => api_error(404, "token_not_found", "The agent token does not exist."),
        }
    }

    fn release_claim(&self, id: &str, now: i64) -> Result<Response> {
        self.expire_claims(now)?;
        let Some(ticket) = self.load_ticket(id)? else {
            return api_error(404, "ticket_not_found", "That task no longer exists.");
        };
        if ticket.status == "ready" {
            return no_store(Response::from_json(&ticket)?);
        }
        if ticket.claimed_by.is_none() && ticket.resume_agent_id.is_none() {
            return api_error(409, "not_claimed", "This ticket has no claim to release.");
        }
        let position = self.next_position("ready")?;
        self.sql.exec(
            "UPDATE tickets SET status='ready', position=?, claimed_by=NULL, claim_expires_at=NULL, resume_agent_id=NULL, updated_at=? WHERE id=?",
            Some(vec![position.into(), now.into(), id.into()]),
        )?;
        no_store(self.ticket_response(id, 200)?)
    }

    fn resume_claim(&self, id: &str, now: i64) -> Result<Response> {
        self.expire_claims(now)?;
        let Some(ticket) = self.load_ticket(id)? else {
            return api_error(404, "ticket_not_found", "That task no longer exists.");
        };
        if !matches!(ticket.status.as_str(), "blocked" | "review") {
            return api_error(
                409,
                "not_resumable_by_agent",
                "Only a Blocked or Review ticket can be resumed.",
            );
        }
        if self.in_progress_is_full()? {
            return api_error(409, "capacity", "Five tasks are already in progress.");
        }
        let agent_id = ticket.claimed_by.clone().or(ticket.resume_agent_id.clone());
        let Some(agent_id) = agent_id else {
            return api_error(
                409,
                "not_resumable_by_agent",
                "This ticket has no agent to resume.",
            );
        };
        let active: Vec<super::CountRow> = self
            .sql
            .exec(
                "SELECT COUNT(*) AS count FROM agent_tokens WHERE agent_id=? AND revoked_at IS NULL
             AND instr(' ' || scopes || ' ', ' tickets:renew-claimed ') > 0
             AND instr(' ' || scopes || ' ', ' tickets:update-claimed ') > 0",
                Some(vec![agent_id.as_str().into()]),
            )?
            .to_array()?;
        if !active.first().is_some_and(|row| row.count > 0) {
            return api_error(
                409,
                "agent_unavailable",
                "The paused agent needs a token with lease and status scopes.",
            );
        }
        if ticket.claimed_by.is_some() {
            let rows: Vec<PositionRow> = self.sql.exec(
                "SELECT COALESCE(MIN(position) - 1, 0) AS position FROM tickets WHERE status='in_progress'",
                None,
            )?.to_array()?;
            let position = rows.first().map(|row| row.position).unwrap_or(0);
            self.sql.exec(
                "UPDATE tickets SET status='in_progress', position=?, updated_at=?, resume_agent_id=NULL WHERE id=? AND status IN ('blocked','review') AND claimed_by=?",
                Some(vec![position.into(), now.into(), id.into(), agent_id.into()]),
            )?;
            return no_store(self.ticket_response(id, 200)?);
        }
        let rows: Vec<PositionRow> = self.sql.exec(
            "SELECT COALESCE(MIN(position) - 1, 0) AS position FROM tickets WHERE status='in_progress'",
            None,
        )?.to_array()?;
        let position = rows.first().map(|row| row.position).unwrap_or(0);
        let ticket = self.assign_claim(id, &agent_id, position, now)?;
        no_store(Response::from_json(&ticket)?)
    }
}
