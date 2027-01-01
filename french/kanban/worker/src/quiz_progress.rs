use super::{api_error, api_error_with_request_id, no_store, observability, Board};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use worker::{Env, Method, Request, RequestInit, Response, Result};

const API_PATH: &str = "/kanban/api/quiz-progress";
const MAX_BODY: usize = 64 * 1024;
const MAX_CHANGE_BYTES: usize = 2 * 1024;
const MAX_BATCH: usize = 50;
const PAGE_SIZE: usize = 100;

pub(super) fn is_route(path: &str) -> bool {
    path == API_PATH
}

pub(super) async fn route(req: Request, env: &Env, request_id: &str) -> Result<Response> {
    let database = env
        .durable_object("BOARD")?
        .id_from_name("personal-quiz-progress")?
        .get_stub()?;
    let url = req.url()?;
    let request_path = req.path().split('?').next().unwrap_or_default().to_string();
    let path = request_path.strip_prefix("/kanban/api").unwrap_or(&request_path);
    let mut target = format!("https://quiz-progress.internal{path}");
    if let Some(query) = url.query() {
        target.push('?');
        target.push_str(query);
    }
    let mut init = RequestInit::new();
    init.with_method(req.method());
    init.with_redirect(worker::RequestRedirect::Manual);
    let headers = worker::Headers::new();
    headers.set("X-Kanban-Request-Id", request_id)?;
    if req.method() == Method::Post {
        let Some(body) = read_body(req).await? else {
            return api_error(413, "body_too_large", "Quiz progress request body is too large.");
        };
        let body = match String::from_utf8(body) {
            Ok(body) => body,
            Err(_) => return api_error(400, "invalid_batch", "Quiz progress batch must be UTF-8 JSON."),
        };
        init.with_body(Some(wasm_bindgen::JsValue::from_str(&body)));
        headers.set("Content-Type", "application/json")?;
    }
    init.with_headers(headers);
    let forwarded = Request::new_with_init(&target, &init)?;
    database.fetch_with_request(forwarded).await
}

async fn read_body(mut req: Request) -> Result<Option<Vec<u8>>> {
    let mut bytes = Vec::new();
    let Ok(mut stream) = req.stream() else {
        return Err(worker::Error::RustError("Quiz progress request body is unavailable".into()));
    };
    while let Some(chunk) = stream.next().await {
        let chunk = chunk?;
        if bytes.len() + chunk.len() > MAX_BODY {
            return Ok(None);
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(Some(bytes))
}

#[derive(Debug, Deserialize, Serialize, Clone, PartialEq)]
#[serde(tag = "kind", deny_unknown_fields)]
enum Change {
    #[serde(rename = "credit")]
    Credit { id: String, at: i64, date: String, quiz: String, source: String },
    #[serde(rename = "dailyComplete")]
    DailyComplete { id: String, at: i64, day: String },
    #[serde(rename = "dailyResult")]
    DailyResult { id: String, at: i64, day: String, #[serde(rename = "attemptId")] attempt_id: String, first: u32, #[serde(rename = "final")] final_score: u32, total: u32 },
    #[serde(rename = "answer")]
    Answer { id: String, at: i64, #[serde(rename = "questionId")] question_id: String, correct: bool, practice: bool },
    #[serde(rename = "pass")]
    Pass { id: String, at: i64, scope: String, direction: String },
    #[serde(rename = "flag")]
    Flag { id: String, at: i64, #[serde(rename = "questionId")] question_id: String, enabled: bool },
    #[serde(rename = "seedCount")]
    SeedCount { id: String, at: i64, date: String, quiz: String, source: String, count: u32 },
    #[serde(rename = "seedHistory")]
    SeedHistory { id: String, at: i64, #[serde(rename = "questionId")] question_id: String, outcomes: Vec<bool>, #[serde(rename = "lastAnsweredAt")] last_answered_at: i64 },
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Batch { version: u8, changes: Vec<Change> }

impl Change {
    fn id(&self) -> &str {
        match self {
            Self::Credit { id, .. } | Self::DailyComplete { id, .. } | Self::DailyResult { id, .. }
            | Self::Answer { id, .. } | Self::Pass { id, .. } | Self::Flag { id, .. }
            | Self::SeedCount { id, .. } | Self::SeedHistory { id, .. } => id,
        }
    }

    fn valid(&self) -> bool {
        let id_ok = !self.id().is_empty() && self.id().len() <= 128
            && self.id().bytes().all(|byte| byte.is_ascii_alphanumeric() || b":._-".contains(&byte));
        if !id_ok { return false; }
        match self {
            Self::Credit { at, date, quiz, source, .. } => *at >= 0 && valid_date(date) && valid_quiz(quiz) && valid_source(source),
            Self::DailyComplete { at, day, .. } => *at >= 0 && valid_date(day),
            Self::DailyResult { at, day, attempt_id, first, final_score, total, .. } => {
                *at >= 0 && valid_date(day) && !attempt_id.is_empty() && attempt_id.len() <= 128 && first <= final_score && final_score <= total && *total <= 100
            }
            Self::Answer { at, question_id, .. } | Self::Flag { at, question_id, .. } => *at >= 0 && valid_question(question_id),
            Self::Pass { at, scope, direction, .. } => *at >= 0 && valid_scope(scope) && matches!(direction.as_str(), "en-mi" | "mi-en"),
            Self::SeedCount { at, date, quiz, source, .. } => *at >= 0 && valid_date(date) && valid_quiz(quiz) && valid_source(source),
            Self::SeedHistory { at, question_id, outcomes, last_answered_at, .. } => {
                *at >= 0 && *last_answered_at >= 0 && valid_question(question_id) && outcomes.len() <= 5
            }
        }
    }
}

fn valid_date(value: &str) -> bool {
    let Some((year, rest)) = value.split_once('-') else { return false; };
    let Some((month, day)) = rest.split_once('-') else { return false; };
    if year.len() != 4 || month.len() != 2 || day.len() != 2 { return false; }
    let (Ok(year), Ok(month), Ok(day)) = (year.parse::<i32>(), month.parse::<u32>(), day.parse::<u32>()) else { return false; };
    if year < 1 || !(1..=12).contains(&month) { return false; }
    let leap = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    let days = match month { 2 if leap => 29, 2 => 28, 4 | 6 | 9 | 11 => 30, _ => 31 };
    (1..=days).contains(&day)
}

fn valid_quiz(value: &str) -> bool {
    matches!(value, "world-flags" | "world-countries" | "world-capitals" | "new-zealand"
        | "country-finder" | "population" | "presidents" | "headlines" | "timeline" | "maori" | "periodic-table")
}

fn valid_source(value: &str) -> bool { matches!(value, "direct" | "random" | "daily") }
fn valid_question(value: &str) -> bool { !value.is_empty() && value.chars().count() <= 256 }
fn valid_scope(value: &str) -> bool {
    !value.is_empty() && value.len() <= 128 && value.bytes().all(|byte| byte.is_ascii_alphanumeric() || b":._-".contains(&byte))
}

impl Board {
    pub(super) async fn quiz_progress_request(&self, req: &mut Request) -> Result<Response> {
        let path = req.path();
        let request_id = req
            .headers()
            .get("X-Kanban-Request-Id")?
            .unwrap_or_else(|| "unavailable".to_string());
        if path != "/quiz-progress" { return api_error(404, "not_found", "Quiz progress route not found."); }
        self.quiz_progress_migrate()?;
        match req.method() {
            Method::Get => {
                let after = req.url()?.query().and_then(|query| query.strip_prefix("after="))
                    .and_then(|value| value.parse::<i64>().ok()).filter(|value| *value >= 0).map(|value| value as u64);
                match after {
                    Some(after) => self.quiz_progress_page(after),
                    None => api_error(400, "invalid_cursor", "Quiz progress cursor is required and must be a non-negative integer."),
                }
            }
            Method::Post => {
                let bytes = req.bytes().await?;
                if bytes.len() > MAX_BODY {
                    return api_error(413, "body_too_large", "Quiz progress request body is too large.");
                }
                let batch: Batch = match serde_json::from_slice(&bytes) {
                    Ok(batch) => batch,
                    Err(_) => return api_error(400, "invalid_batch", "Quiz progress batch must be valid JSON."),
                };
                if batch.version != 1 || batch.changes.is_empty() || batch.changes.len() > MAX_BATCH {
                    return api_error(400, "invalid_batch", "Quiz progress batch version or size is invalid.");
                }
                let mut ids = HashSet::new();
                for change in &batch.changes {
                    if serde_json::to_vec(change).is_ok_and(|bytes| bytes.len() <= MAX_CHANGE_BYTES)
                        && change.valid() && ids.insert(change.id().to_string()) { continue; }
                    return api_error(400, "invalid_change", "Quiz progress contains an invalid or repeated change.");
                }
                self.quiz_progress_append(batch.changes, &request_id)
            }
            _ => api_error(405, "method_not_allowed", "This method is not supported."),
        }
    }

    fn quiz_progress_migrate(&self) -> Result<()> {
        self.sql.exec("CREATE TABLE IF NOT EXISTS quiz_changes (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, payload TEXT NOT NULL)", None)?;
        Ok(())
    }

    fn quiz_progress_page(&self, after: u64) -> Result<Response> {
        #[derive(Deserialize)] struct Row { seq: u64, payload: String }
        let rows: Vec<Row> = self.sql.exec(
            "SELECT seq, payload FROM quiz_changes WHERE seq > ? ORDER BY seq LIMIT ?",
            Some(vec![(after as i64).into(), ((PAGE_SIZE + 1) as i64).into()]),
        )?.to_array()?;
        if rows.is_empty() && after > 0 {
            #[derive(Deserialize)]
            struct Head { seq: u64 }
            let head: Head = self.sql.exec(
                "SELECT COALESCE(MAX(seq), 0) AS seq FROM quiz_changes", None,
            )?.one()?;
            if after > head.seq {
                return no_store(Response::from_json(&serde_json::json!({
                    "version": 1, "rows": [], "more": false, "reset": true,
                }))?);
            }
        }
        let more = rows.len() > PAGE_SIZE;
        let rows = rows.into_iter().take(PAGE_SIZE).map(|row| {
            let change = serde_json::from_str::<Change>(&row.payload)
                .map_err(|_| worker::Error::RustError("Stored quiz progress is invalid".into()))?;
            Ok(serde_json::json!({ "seq": row.seq, "change": change }))
        }).collect::<Result<Vec<_>>>()?;
        no_store(Response::from_json(&serde_json::json!({ "version": 1, "rows": rows, "more": more }))?)
    }

    fn quiz_progress_append(&self, changes: Vec<Change>, request_id: &str) -> Result<Response> {
        let accepted = self.transaction_sync(move |board| {
            let mut accepted = Vec::with_capacity(changes.len());
            let mut inserts = Vec::new();
            for change in &changes {
                let payload = serde_json::to_string(change)
                    .map_err(|_| worker::Error::RustError("Could not encode quiz progress".into()))?;
                let previous: Vec<Existing> = board.sql.exec(
                    "SELECT payload FROM quiz_changes WHERE id = ?",
                    Some(vec![change.id().into()]),
                )?.to_array()?;
                if let Some(row) = previous.first() {
                    if row.payload != payload { return Ok(None); }
                } else {
                    inserts.push((change.id().to_string(), payload));
                }
                accepted.push(change.id().to_string());
            }
            for (id, payload) in inserts {
                board.sql.exec("INSERT INTO quiz_changes(id, payload) VALUES (?, ?)", Some(vec![id.into(), payload.into()]))?;
            }
            Ok(Some(accepted))
        });
        match accepted {
            Ok(Some(accepted)) => no_store(Response::from_json(&serde_json::json!({ "accepted": accepted }))?),
            Ok(None) => api_error(409, "change_conflict", "A quiz change ID already has different data."),
            Err(_) => {
                observability::log(
                    observability::Level::Error,
                    serde_json::json!({
                        "event": "quiz_progress_storage_failed",
                        "component": "quiz_progress",
                        "stage": "write_batch",
                        "error_code": "storage_unavailable",
                        "request_id": request_id,
                    }),
                );
                api_error_with_request_id(500, "storage_unavailable", "Quiz progress could not be stored.", &request_id)
            }
        }
    }
}

#[derive(Deserialize)]
struct Existing { payload: String }
