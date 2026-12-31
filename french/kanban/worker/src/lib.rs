use futures_util::StreamExt;
use js_sys::Reflect;
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::{cell::RefCell, rc::Rc};
use wasm_bindgen::{JsCast, JsValue};
use worker::*;

mod agent;
mod blogs;
mod owner;
mod observability;
mod quiz_progress;

const IN_PROGRESS_LIMIT: i64 = 5;

fn authorized(ctx: &Context) -> bool {
    let raw: &JsValue = ctx.as_ref().as_ref();
    Reflect::get(raw, &JsValue::from_str("access"))
        .ok()
        .filter(|access| access.is_object())
        .and_then(|access| Reflect::get(&access, &JsValue::from_str("aud")).ok())
        .and_then(|aud| aud.as_string())
        .is_some_and(|aud| !aud.is_empty())
}

fn no_store(mut response: Response) -> Result<Response> {
    response.headers_mut().set("Cache-Control", "no-store")?;
    response.headers_mut().set("X-Content-Type-Options", "nosniff")?;
    response.headers_mut().set("Referrer-Policy", "same-origin")?;
    Ok(response)
}

fn api_error(status: u16, code: &str, message: &str) -> Result<Response> {
    let request_id = new_id().unwrap_or_else(|_| "unavailable".to_string());
    api_error_with_request_id(status, code, message, &request_id)
}

fn api_error_with_request_id(
    status: u16,
    code: &str,
    message: &str,
    request_id: &str,
) -> Result<Response> {
    if status >= 500 {
        observability::log(
            observability::Level::Error,
            serde_json::json!({
                "event": "http_server_error",
                "component": "kanban-worker",
                "error_code": code,
                "status": status,
                "request_id": request_id,
            }),
        );
    }
    let mut response = Response::from_json(&serde_json::json!({ "error": code, "message": message, "request_id": request_id }))?;
    response = response.with_status(status);
    no_store(response)
}

#[event(fetch)]
pub async fn main(req: Request, env: Env, ctx: Context) -> Result<Response> {
    let request_id = new_id().unwrap_or_else(|_| "unavailable".to_string());
    match handle_request(req, env, ctx, &request_id).await {
        Ok(response) => Ok(response),
        Err(error) => {
            observability::server_error("uncaught_worker_error", "fetch", &request_id);
            Err(error)
        }
    }
}

async fn handle_request(
    mut req: Request,
    env: Env,
    ctx: Context,
    request_id: &str,
) -> Result<Response> {
    let request_path = req.path().split('?').next().unwrap_or_default().to_string();
    let preview = env.var("KANBAN_PREVIEW").is_ok_and(|value| value.to_string() == "1");
    if let Some(path) = request_path.strip_prefix("/kanban/agent-api/") {
        return agent::route(req, &env, path, preview, request_id).await;
    }
    // In previews the JavaScript entry point validates the Access assertion
    // before forwarding the authenticated email as an in-process binding.
    let preview_email = preview.then(|| env.var("KANBAN_PREVIEW_USER").ok())
        .flatten().map(|email| email.to_string()).filter(|email| !email.is_empty());
    let signed_in = if preview { preview_email.is_some() } else { authorized(&ctx) };
    if !signed_in {
        return api_error(403, "sign_in_required", "Sign in with Cloudflare Access to use the board API.");
    }
    if !request_path.starts_with("/kanban/api/") {
        return no_store(Response::error("Not found", 404)?);
    }
    let path = request_path.strip_prefix("/kanban").unwrap_or(&request_path).to_string();
    let owner_path = path.trim_start_matches("/api/");
    let owner_route = owner::is_route(req.method(), owner_path);
    if !matches!(req.method(), Method::Get | Method::Post | Method::Patch) {
        return api_error(405, "method_not_allowed", "This method is not supported.");
    }
    if req.method() != Method::Get {
        let expected_origin = req.url()?.origin().ascii_serialization();
        if req.headers().get("Origin")?.as_deref() != Some(expected_origin.as_str()) {
            return api_error(403, "same_origin_required", "Use the board from this origin to make changes.");
        }
    }
    let blogs_route = blogs::is_route(&request_path);
    let quiz_progress_route = quiz_progress::is_route(&request_path);
    if owner_route || blogs_route || quiz_progress_route {
        let admin = if let Some(email) = preview_email {
            env.var("KANBAN_AGENT_ADMIN_EMAIL").is_ok_and(|admin| {
                email.eq_ignore_ascii_case(admin.to_string().trim())
            })
        } else {
            owner::is_admin(&env, &ctx).await?
        };
        if !admin && (blogs_route || quiz_progress_route) {
            return api_error(403, "owner_required", "Only the owner can access this feature.");
        }
        if !admin {
            return api_error(403, "agent_admin_required", "Only the configured Kanban administrator can manage agent tokens and claims.");
        }
    }
    if blogs_route {
        return blogs::route(req, &env, request_id).await;
    }
    if quiz_progress_route {
        return quiz_progress::route(req, &env, request_id).await;
    }
    if path == "/api/tickets" && req.method() == Method::Get {
        // Listing is read-only; all mutation decisions and SQL writes run in the Durable Object.
    } else if path.starts_with("/api/tickets/done/") && req.method() == Method::Get {
        // The Done history is paged separately so it is not part of the initial board request.
    } else if path == "/api/tickets" && req.method() == Method::Post {
        // Create ticket.
    } else if path.starts_with("/api/tickets/") && req.method() == Method::Patch
        && !path.trim_start_matches("/api/tickets/").contains('/') {
        // Ticket edit, move, and reorder.
    } else if owner_route {
        // Manage agent credentials or control a ticket's claim.
    } else {
        return api_error(404, "not_found", "API route not found.");
    }

    let body = if req.method() == Method::Post || req.method() == Method::Patch {
        let bytes = req.bytes().await?;
        Some(String::from_utf8(bytes).map_err(|_| Error::RustError("Request body must be UTF-8 JSON".into()))?)
    } else { None };
    let mut init = RequestInit::new();
    init.with_method(req.method());
    let headers = Headers::new();
    headers.set("X-Kanban-Request-Id", request_id)?;
    if let Some(body) = body {
        init.with_body(Some(JsValue::from_str(&body)));
        headers.set("Content-Type", "application/json")?;
    }
    init.with_headers(headers);
    let internal_path = path.strip_prefix("/api").unwrap_or(&path);
    forward_to_board(&env, internal_path, &init, request_id).await
}

async fn read_small_json<T: DeserializeOwned>(req: &mut Request) -> Result<Option<T>> {
    let Ok(mut stream) = req.stream() else { return Ok(None); };
    let mut body = Vec::new();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk?;
        if body.len() + chunk.len() > 4096 {
            return Ok(None);
        }
        body.extend_from_slice(&chunk);
    }
    Ok(serde_json::from_slice(&body).ok())
}

async fn forward_to_board(
    env: &Env,
    path: &str,
    init: &RequestInit,
    request_id: &str,
) -> Result<Response> {
    let board = env.durable_object("BOARD")?;
    let stub = board.id_from_name("kanban-board")?.get_stub()?;
    let forwarded = Request::new_with_init(&format!("https://board.internal{path}"), init)?;
    match stub.fetch_with_request(forwarded).await {
        // Responses returned from another Worker/Durable Object have immutable
        // headers. The Durable Object applies no-store before returning them.
        Ok(response) => Ok(response),
        Err(_) => {
            observability::server_error("durable_object_unavailable", "board_fetch", &request_id);
            api_error_with_request_id(503, "service_unavailable", "The board could not be reached. Check its state before retrying.", request_id)
        }
    }
}

#[derive(Deserialize)]
struct StorageUsage {
    database_bytes: usize,
}

#[event(scheduled)]
pub async fn scheduled(event: ScheduledEvent, env: Env, _ctx: ScheduleContext) {
    for object_name in ["kanban-board", "personal-blogs", "personal-quiz-progress"] {
        match storage_usage(&env, object_name).await {
            Ok(database_bytes) => observability::log(
                observability::Level::Info,
                serde_json::json!({
                    "event": "storage_usage",
                    "component": "kanban-worker",
                    "object_name": object_name,
                    "database_bytes": database_bytes,
                    "cron": event.cron(),
                }),
            ),
            Err(_) => observability::log(
                observability::Level::Error,
                serde_json::json!({
                    "event": "storage_probe_failed",
                    "component": "kanban-worker",
                    "object_name": object_name,
                    "stage": "read_database_size",
                    "cron": event.cron(),
                }),
            ),
        }
    }
}

async fn storage_usage(env: &Env, object_name: &str) -> Result<usize> {
    let namespace = env.durable_object("BOARD")?;
    let stub = namespace.id_from_name(object_name)?.get_stub()?;
    let request = Request::new("https://board.internal/_internal/storage-usage", Method::Get)?;
    let mut response = stub.fetch_with_request(request).await?;
    if !(200..300).contains(&response.status_code()) {
        return Err(Error::RustError("Storage probe failed".into()));
    }
    Ok(response.json::<StorageUsage>().await?.database_bytes)
}

fn storage_error_code(error: &Error) -> &'static str {
    let message = format!("{error:?}").to_ascii_uppercase();
    if message.contains("SQLITE_FULL") || message.contains("DATABASE OR DISK IS FULL") {
        "storage_full"
    } else {
        "backend_error"
    }
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum Status { Todo, Ready, InProgress, Blocked, Review, Done }

impl Status {
    fn as_str(&self) -> &'static str {
        match self { Self::Todo => "todo", Self::Ready => "ready", Self::InProgress => "in_progress", Self::Blocked => "blocked", Self::Review => "review", Self::Done => "done" }
    }
    fn parse(value: &str) -> Option<Self> {
        match value { "todo" => Some(Self::Todo), "ready" => Some(Self::Ready), "in_progress" => Some(Self::InProgress), "blocked" => Some(Self::Blocked), "review" => Some(Self::Review), "done" => Some(Self::Done), _ => None }
    }
}

#[derive(Deserialize)]
struct CreateTicket { title: String, description: String }

#[derive(Deserialize, Default)]
struct UpdateTicket {
    title: Option<String>,
    description: Option<String>,
    pr_url: Option<String>,
    status: Option<String>,
    before_id: Option<String>,
    after_id: Option<String>,
}

#[derive(Serialize, Deserialize, Clone)]
struct Ticket {
    id: String,
    title: String,
    description: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pr_url: Option<String>,
    status: String,
    position: i64,
    created_at: i64,
    updated_at: i64,
    claimed_by: Option<String>,
    claim_expires_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    resume_agent_id: Option<String>,
}

fn now_ms() -> i64 { js_sys::Date::now() as i64 }

fn is_ticket_id(id: &str) -> bool {
    id.len() == 36 && id.bytes().enumerate().all(|(index, byte)| {
        if matches!(index, 8 | 13 | 18 | 23) { byte == b'-' } else { byte.is_ascii_hexdigit() }
    })
}

fn valid_pr_url(value: &str) -> bool {
    let Some(path) = value.strip_prefix("https://github.com/") else { return false; };
    let mut segments = path.split('/');
    let owner = segments.next().unwrap_or_default();
    let repository = segments.next().unwrap_or_default();
    let pull_marker = segments.next().unwrap_or_default();
    let number = segments.next().unwrap_or_default().split(|character| matches!(character, '/' | '?' | '#')).next().unwrap_or_default();
    !owner.is_empty() && !repository.is_empty() && pull_marker == "pull"
        && !number.is_empty() && number.bytes().all(|byte| byte.is_ascii_digit())
}

fn new_id() -> Result<String> {
    let global = js_sys::global();
    let crypto = Reflect::get(&global, &JsValue::from_str("crypto")).map_err(Error::from)?;
    let random_uuid = Reflect::get(&crypto, &JsValue::from_str("randomUUID")).map_err(Error::from)?;
    let function: js_sys::Function = random_uuid.dyn_into().map_err(|_| Error::RustError("crypto.randomUUID is unavailable".into()))?;
    function.call0(&crypto).map_err(Error::from)?.as_string().ok_or_else(|| Error::RustError("Could not create ticket ID".into()))
}

#[durable_object]
pub struct Board { sql: Rc<SqlStorage>, storage: JsValue }

// Keep the Stage 1 class exported so Cloudflare can deploy the new script
// without deleting or renaming the existing BoardProbe namespace. It is no
// longer bound to the Worker; stored probe data remains untouched.
#[durable_object]
pub struct BoardProbe;

impl DurableObject for BoardProbe {
    fn new(_state: State, _env: Env) -> Self { Self }

    async fn fetch(&self, _req: Request) -> Result<Response> {
        Response::error("Probe retired", 410)
    }
}

impl DurableObject for Board {
    fn new(state: State, _env: Env) -> Self {
        let storage = state.storage();
        let storage_raw = <worker::worker_sys::DurableObjectStorage as AsRef<JsValue>>::as_ref(storage.as_raw()).clone();
        Self { sql: Rc::new(storage.sql()), storage: storage_raw }
    }

    async fn fetch(&self, mut req: Request) -> Result<Response> {
        let path = req.path().split('?').next().unwrap_or_default().to_string();
        if path == "/_internal/storage-usage" && req.method() == Method::Get {
            return no_store(Response::from_json(&serde_json::json!({
                "database_bytes": self.sql.database_size(),
            }))?);
        }
        let stage = if blogs::is_route(&path) {
            "blogs"
        } else if path == "/quiz-progress" {
            "quiz_progress"
        } else if path.starts_with("/agent/") {
            "agent"
        } else if owner::is_route(req.method(), path.trim_start_matches('/')) {
            "owner"
        } else {
            "tickets"
        };
        let request_id = req
            .headers()
            .get("X-Kanban-Request-Id")?
            .unwrap_or_else(|| "unavailable".to_string());
        match self.fetch_request(&mut req, &path).await {
            Ok(response) => Ok(response),
            Err(error) => {
                observability::log(
                    observability::Level::Error,
                    serde_json::json!({
                        "event": "uncaught_durable_object_error",
                        "component": "kanban-durable-object",
                        "stage": stage,
                        "error_code": storage_error_code(&error),
                        "request_id": request_id,
                    }),
                );
                Err(error)
            }
        }
    }

}

impl Board {
    async fn fetch_request(&self, req: &mut Request, path: &str) -> Result<Response> {
        if blogs::is_route(path) {
            return self.blogs_request(req).await;
        }
        if path == "/quiz-progress" {
            return self.quiz_progress_request(req).await;
        }
        self.migrate()?;
        if let Some(path) = path.strip_prefix("/agent/") {
            return self.agent_request(&req, path);
        }
        if owner::is_route(req.method(), path.trim_start_matches('/')) {
            return self.owner_request(req, path.trim_start_matches('/')).await;
        }
        if path == "/tickets" && req.method() == Method::Get {
            let tickets: Vec<Ticket> = self.transaction_sync(|board| {
                board.expire_claims(now_ms())?;
                board.sql.exec(
                    "SELECT id, title, description, status, position, created_at, updated_at, claimed_by, claim_expires_at, resume_agent_id, pr_url FROM tickets WHERE status!='done' ORDER BY CASE status WHEN 'todo' THEN 0 WHEN 'ready' THEN 1 WHEN 'in_progress' THEN 2 WHEN 'blocked' THEN 3 ELSE 4 END, position, id",
                    None,
                )?.to_array()
            })?;
            return no_store(Response::from_json(&tickets)?);
        }
        if let Some(cursor) = path.strip_prefix("/tickets/done/") {
            if req.method() == Method::Get {
                let cursor: Vec<&str> = cursor.split('/').collect();
                let after = match cursor.as_slice() {
                    ["first"] => None,
                    [updated_at, id] => match updated_at.parse::<i64>() {
                        Ok(updated_at) if !id.is_empty() => Some((updated_at, (*id).to_string())),
                        _ => return api_error(400, "invalid_cursor", "Done page cursor is invalid."),
                    },
                    _ => return api_error(400, "invalid_cursor", "Done page cursor is invalid."),
                };
                let (tickets, has_more): (Vec<Ticket>, bool) = self.transaction_sync(move |board| {
                    let mut tickets: Vec<Ticket> = if let Some((updated_at, id)) = after {
                        board.sql.exec(
                            "SELECT id, title, description, status, position, created_at, updated_at, claimed_by, claim_expires_at, resume_agent_id, pr_url FROM tickets WHERE status='done' AND (updated_at < ? OR (updated_at = ? AND id < ?)) ORDER BY updated_at DESC, id DESC LIMIT 11",
                            Some(vec![updated_at.into(), updated_at.into(), id.into()]),
                        )?.to_array()?
                    } else {
                        board.sql.exec(
                            "SELECT id, title, description, status, position, created_at, updated_at, claimed_by, claim_expires_at, resume_agent_id, pr_url FROM tickets WHERE status='done' ORDER BY updated_at DESC, id DESC LIMIT 11",
                            None,
                        )?.to_array()?
                    };
                    let has_more = tickets.len() > 10;
                    tickets.truncate(10);
                    Ok((tickets, has_more))
                })?;
                return no_store(Response::from_json(&serde_json::json!({ "tickets": tickets, "has_more": has_more }))?);
            }
        }
        if path == "/tickets" && req.method() == Method::Post {
            let input: CreateTicket = req.json().await?;
            let request_id = req.headers().get("X-Kanban-Request-Id")?.unwrap_or_else(|| "unavailable".to_string());
            return no_store(self.create(input, &request_id)?);
        }
        if let Some(id) = path.strip_prefix("/tickets/") {
            if req.method() == Method::Patch {
                let input: UpdateTicket = req.json().await?;
                return no_store(self.update(id, input)?);
            }
        }
        api_error(404, "not_found", "Ticket route not found.")
    }
}

impl Clone for Board {
    fn clone(&self) -> Self { Self { sql: Rc::clone(&self.sql), storage: self.storage.clone() } }
}

impl Board {
    fn transaction_sync<T: 'static>(&self, operation: impl FnOnce(Board) -> Result<T> + 'static) -> Result<T> {
        let board = self.clone();
        let outcome: Rc<RefCell<Option<Result<T>>>> = Rc::new(RefCell::new(None));
        let callback_outcome = Rc::clone(&outcome);
        let callback = wasm_bindgen::closure::Closure::once_into_js(move || -> std::result::Result<JsValue, JsValue> {
            match operation(board) {
                Ok(value) => { *callback_outcome.borrow_mut() = Some(Ok(value)); Ok(JsValue::UNDEFINED) }
                Err(error) => { *callback_outcome.borrow_mut() = Some(Err(error)); Err(JsValue::from_str("Kanban transaction rolled back")) }
            }
        });
        let method = Reflect::get(&self.storage, &JsValue::from_str("transactionSync")).map_err(Error::from)?;
        let method: js_sys::Function = method.dyn_into().map_err(|_| Error::RustError("SQLite transactionSync is unavailable".into()))?;
        // The callback is invoked synchronously by the Durable Object storage API.
        match method.call1(&self.storage, &callback) {
            Ok(_) => outcome.borrow_mut().take().unwrap_or_else(|| Err(Error::RustError("SQLite transaction did not complete".into()))),
            Err(js_error) => match outcome.borrow_mut().take() {
                Some(Err(operation_error)) => Err(operation_error),
                Some(Ok(_)) | None => Err(Error::from(js_error)),
            },
        }
    }

    fn migrate(&self) -> Result<()> {
        self.transaction_sync(move |board| board.migrate_inner())
    }

    fn migrate_inner(&self) -> Result<()> {
        self.sql.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)", None)?;
        let versions: Vec<MigrationVersion> = self.sql.exec("SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations", None)?.to_array()?;
        let version = versions.first().map(|row| row.version).unwrap_or(0);
        if version < 1 {
            self.sql.exec("CREATE TABLE tickets (id TEXT PRIMARY KEY, title TEXT NOT NULL CHECK(length(trim(title)) > 0), description TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('todo','ready','in_progress','blocked','review','done')), position INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, claimed_by TEXT, claim_expires_at INTEGER, CHECK((claimed_by IS NULL) = (claim_expires_at IS NULL)), CHECK(claimed_by IS NULL OR status = 'in_progress'))", None)?;
            self.sql.exec("CREATE INDEX tickets_by_status_order ON tickets(status, position, id)", None)?;
            self.sql.exec("CREATE INDEX tickets_by_claim_expiry ON tickets(claim_expires_at) WHERE claim_expires_at IS NOT NULL", None)?;
            self.sql.exec("CREATE TABLE agent_tokens (token_hash BLOB PRIMARY KEY, agent_id TEXT NOT NULL, scopes TEXT NOT NULL, created_at INTEGER NOT NULL, revoked_at INTEGER)", None)?;
            self.sql.exec("CREATE TABLE request_idempotency (principal TEXT NOT NULL, key TEXT NOT NULL, response_json TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(principal, key))", None)?;
            self.sql.exec("INSERT INTO schema_migrations(version, applied_at) VALUES (1, ?)", Some(vec![now_ms().into()]))?;
        }
        if version < 2 {
            self.sql.exec("CREATE INDEX request_idempotency_by_age ON request_idempotency(created_at)", None)?;
            self.sql.exec("INSERT INTO schema_migrations(version, applied_at) VALUES (2, ?)", Some(vec![now_ms().into()]))?;
        }
        if version < 3 {
            self.sql.exec(
                "ALTER TABLE tickets ADD COLUMN resume_agent_id TEXT CHECK(resume_agent_id IS NULL OR status='blocked')",
                None,
            )?;
            self.sql.exec("INSERT INTO schema_migrations(version, applied_at) VALUES (3, ?)", Some(vec![now_ms().into()]))?;
        }
        if version < 4 {
            self.sql.exec("ALTER TABLE tickets ADD COLUMN pr_url TEXT", None)?;
            self.sql.exec("INSERT INTO schema_migrations(version, applied_at) VALUES (4, ?)", Some(vec![now_ms().into()]))?;
        }
        if version < 5 {
            self.sql.exec("DROP INDEX tickets_by_status_order", None)?;
            self.sql.exec("DROP INDEX tickets_by_claim_expiry", None)?;
            self.sql.exec(
                "CREATE TABLE tickets_v5 (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL CHECK(length(trim(title)) > 0),
                    description TEXT NOT NULL,
                    status TEXT NOT NULL CHECK(status IN ('todo','ready','in_progress','blocked','review','done')),
                    position INTEGER NOT NULL,
                    created_at INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL,
                    claimed_by TEXT,
                    claim_expires_at INTEGER,
                    resume_agent_id TEXT CHECK(resume_agent_id IS NULL OR status='blocked'),
                    pr_url TEXT,
                    CHECK((claimed_by IS NULL) = (claim_expires_at IS NULL)),
                    CHECK(claimed_by IS NULL OR status IN ('in_progress','blocked','review'))
                )",
                None,
            )?;
            self.sql.exec("INSERT INTO tickets_v5(id,title,description,status,position,created_at,updated_at,claimed_by,claim_expires_at,resume_agent_id,pr_url) SELECT id,title,description,status,position,created_at,updated_at,claimed_by,claim_expires_at,resume_agent_id,pr_url FROM tickets", None)?;
            self.sql.exec("DROP TABLE tickets", None)?;
            self.sql.exec("ALTER TABLE tickets_v5 RENAME TO tickets", None)?;
            self.sql.exec("CREATE INDEX tickets_by_status_order ON tickets(status, position, id)", None)?;
            self.sql.exec("CREATE INDEX tickets_by_claim_expiry ON tickets(claim_expires_at) WHERE claim_expires_at IS NOT NULL", None)?;
            self.sql.exec("INSERT INTO schema_migrations(version, applied_at) VALUES (5, ?)", Some(vec![now_ms().into()]))?;
        }
        if version < 6 {
            self.sql.exec("CREATE INDEX tickets_by_done_recent ON tickets(status, updated_at DESC, id DESC)", None)?;
            self.sql.exec("INSERT INTO schema_migrations(version, applied_at) VALUES (6, ?)", Some(vec![now_ms().into()]))?;
        }
        Ok(())
    }

    fn expire_claims(&self, now: i64) -> Result<()> {
        let expired: Vec<IdRow> = self.sql.exec("SELECT id FROM tickets WHERE claim_expires_at IS NOT NULL AND claim_expires_at <= ? ORDER BY claim_expires_at, id", Some(vec![now.into()]))?.to_array()?;
        for ticket in expired {
            let pos = self.next_position("ready")?;
            self.sql.exec("UPDATE tickets SET status='ready', position=?, claimed_by=NULL, claim_expires_at=NULL, updated_at=? WHERE id=? AND claim_expires_at <= ?", Some(vec![pos.into(), now.into(), ticket.id.into(), now.into()]))?;
        }
        Ok(())
    }

    fn next_position(&self, status: &str) -> Result<i64> {
        let rows: Vec<PositionRow> = self.sql.exec("SELECT COALESCE(MAX(position), -1) + 1 AS position FROM tickets WHERE status=?", Some(vec![status.into()]))?.to_array()?;
        Ok(rows.first().map(|r| r.position).unwrap_or(0))
    }

    fn in_progress_is_full(&self) -> Result<bool> {
        let rows: Vec<CountRow> = self.sql.exec(
            "SELECT COUNT(*) AS count FROM tickets WHERE status='in_progress'",
            None,
        )?.to_array()?;
        Ok(rows.first().is_some_and(|row| row.count >= IN_PROGRESS_LIMIT))
    }

    fn create(&self, input: CreateTicket, request_id: &str) -> Result<Response> {
        let title = input.title.trim();
        if title.is_empty() || title.chars().count() > 120 || input.description.trim().is_empty() {
            return api_error(400, "invalid_ticket", "A title (up to 120 characters) and description are required.");
        }
        let now = now_ms();
        let id = new_id()?;
        let create_id = id.clone();
        let title = title.to_string();
        let description = input.description.trim().to_string();
        self.transaction_sync(move |board| {
            board.expire_claims(now)?;
            let pos = board.next_position("ready")?;
            board.sql.exec("INSERT INTO tickets(id,title,description,status,position,created_at,updated_at) VALUES(?,?,?,'ready',?,?,?)", Some(vec![create_id.clone().into(), title.into(), description.into(), pos.into(), now.into(), now.into()]))?;
            Ok(())
        })?;
        self.ticket_response_with_request_id(&id, 201, Some(request_id))
    }

    fn update(&self, id: &str, input: UpdateTicket) -> Result<Response> {
        if input.title.as_ref().is_some_and(|s| s.trim().is_empty() || s.chars().count() > 120) || input.description.as_ref().is_some_and(|s| s.trim().is_empty()) || input.pr_url.as_ref().is_some_and(|s| !s.trim().is_empty() && !valid_pr_url(s.trim())) {
            return api_error(400, "invalid_ticket", "Title and description must contain text, title is limited to 120 characters, and pull request URLs must point to a GitHub pull request.");
        }
        let ticket_id = id.to_string();
        self.transaction_sync(move |board| board.update_inner(&ticket_id, input))
    }

    fn update_inner(&self, id: &str, input: UpdateTicket) -> Result<Response> {
        let result = (|| -> Result<Response> {
            let now = now_ms();
            self.expire_claims(now)?;
            let existing = self.load_ticket(id)?;
            let Some(ticket) = existing else { return api_error(404, "ticket_not_found", "That task no longer exists."); };
            let new_status = match input.status.as_deref() {
                Some(value) => match Status::parse(value) { Some(status) => Some(status), None => return api_error(400, "invalid_status", "Choose one of the six board columns.") },
                None => None,
            };
            let dest = new_status.unwrap_or_else(|| Status::parse(&ticket.status).unwrap_or(Status::Ready));
            let clear_claim = matches!(dest.as_str(), "done" | "ready" | "todo");
            let mut status = ticket.status.clone();
            let mut position = ticket.position;
            if dest.as_str() != ticket.status {
                if dest.as_str() == "in_progress" && self.in_progress_is_full()? {
                    return api_error(409, "capacity", "Five tasks are already in progress.");
                }
                let mut ids = self.ids_for_status(dest.as_str(), Some(id))?;
                let insertion = if ticket.status == "blocked" && dest.as_str() == "in_progress" { 0 }
                    else if dest.as_str() == "todo" || (input.before_id.is_none() && input.after_id.is_none()) { ids.len() }
                    else if let Some(before) = input.before_id.as_deref() { ids.iter().position(|x| x == before).unwrap_or(ids.len()) }
                    else if let Some(after) = input.after_id.as_deref() { ids.iter().position(|x| x == after).map(|i| i + 1).unwrap_or(ids.len()) }
                    else { ids.len() };
                ids.insert(insertion.min(ids.len()), id.to_string());
                for (i, ticket_id) in ids.iter().enumerate() {
                    self.sql.exec("UPDATE tickets SET status=?, position=?, updated_at=CASE WHEN id=? THEN ? ELSE updated_at END, claimed_by=CASE WHEN id=? AND ? THEN NULL ELSE claimed_by END, claim_expires_at=CASE WHEN id=? AND ? THEN NULL ELSE claim_expires_at END, resume_agent_id=CASE WHEN id=? THEN NULL ELSE resume_agent_id END WHERE id=?", Some(vec![dest.as_str().into(), (i as i64).into(), id.into(), now.into(), id.into(), (clear_claim as i64).into(), id.into(), (clear_claim as i64).into(), id.into(), ticket_id.clone().into()]))?;
                    if ticket_id == id { position = i as i64; }
                }
                status = dest.as_str().to_string();
                // Compact the source column after the move.
                let source_ids = self.ids_for_status(&ticket.status, None)?;
                for (i, ticket_id) in source_ids.iter().enumerate() { self.sql.exec("UPDATE tickets SET position=? WHERE id=?", Some(vec![(i as i64).into(), ticket_id.clone().into()]))?; }
            } else if input.before_id.is_some() || input.after_id.is_some() {
                let mut ids = self.ids_for_status(&ticket.status, Some(id))?;
                let insertion = if let Some(before) = input.before_id.as_deref() { ids.iter().position(|x| x == before).unwrap_or(ids.len()) }
                    else if let Some(after) = input.after_id.as_deref() { ids.iter().position(|x| x == after).map(|i| i + 1).unwrap_or(ids.len()) }
                    else { ids.len() };
                ids.insert(insertion.min(ids.len()), id.to_string());
                for (i, ticket_id) in ids.iter().enumerate() { self.sql.exec("UPDATE tickets SET position=?, updated_at=CASE WHEN id=? THEN ? ELSE updated_at END WHERE id=?", Some(vec![(i as i64).into(), id.into(), now.into(), ticket_id.clone().into()]))?; }
                position = ids.iter().position(|x| x == id).unwrap_or(0) as i64;
            }
            let title = input.title.as_deref().map(str::trim).unwrap_or(&ticket.title);
            let description = input.description.as_deref().map(str::trim).unwrap_or(&ticket.description);
            let pr_url = input.pr_url.as_ref().map(|value| value.trim().to_string()).unwrap_or_else(|| ticket.pr_url.clone().unwrap_or_default());
            self.sql.exec("UPDATE tickets SET title=?, description=?, status=?, position=?, pr_url=CASE WHEN ?='' THEN NULL ELSE ? END, updated_at=? WHERE id=?", Some(vec![title.into(), description.into(), status.into(), position.into(), pr_url.clone().into(), pr_url.into(), now.into(), id.into()]))?;
            self.load_ticket(id)?.ok_or_else(|| Error::RustError("Updated ticket could not be read".into())).and_then(|t| Response::from_json(&t))
        })();
        result
    }

    fn ids_for_status(&self, status: &str, exclude: Option<&str>) -> Result<Vec<String>> {
        let rows: Vec<IdRow> = if let Some(exclude) = exclude {
            self.sql.exec("SELECT id FROM tickets WHERE status=? AND id<>? ORDER BY position,id", Some(vec![status.into(), exclude.into()]))?.to_array()?
        } else {
            self.sql.exec("SELECT id FROM tickets WHERE status=? ORDER BY position,id", Some(vec![status.into()]))?.to_array()?
        };
        Ok(rows.into_iter().map(|r| r.id).collect())
    }

    fn load_ticket(&self, id: &str) -> Result<Option<Ticket>> {
        let mut rows: Vec<Ticket> = self.sql.exec("SELECT id,title,description,status,position,created_at,updated_at,claimed_by,claim_expires_at,resume_agent_id,pr_url FROM tickets WHERE id=?", Some(vec![id.into()]))?.to_array()?;
        Ok(rows.pop())
    }

    fn ticket_response(&self, id: &str, status: u16) -> Result<Response> {
        self.ticket_response_with_request_id(id, status, None)
    }

    fn ticket_response_with_request_id(
        &self,
        id: &str,
        status: u16,
        request_id: Option<&str>,
    ) -> Result<Response> {
        match self.load_ticket(id)? {
            Some(ticket) => Ok(Response::from_json(&ticket)?.with_status(status)),
            None => match request_id {
                Some(request_id) => api_error_with_request_id(500, "storage_error", "The task was saved but could not be read back.", request_id),
                None => api_error(500, "storage_error", "The task was saved but could not be read back."),
            },
        }
    }
}

#[derive(Deserialize)] struct MigrationVersion { version: i64 }
#[derive(Deserialize)] struct IdRow { id: String }
#[derive(Deserialize)] struct PositionRow { position: i64 }
#[derive(Deserialize)] struct CountRow { count: i64 }
