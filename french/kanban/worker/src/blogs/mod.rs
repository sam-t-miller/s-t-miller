mod feed;

use super::{api_error, new_id, no_store, now_ms, observability, read_small_json, Board};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use worker::{Env, Headers, Method, Request, RequestInit, Response, Result, Url};

const PATH: &str = "/kanban/api/blogs";
const ARTICLE_PREFIX: &str = "/kanban/api/blogs/";

pub(super) fn is_route(path: &str) -> bool {
    path == PATH || path.starts_with(ARTICLE_PREFIX)
}

pub(super) async fn route(
    mut req: Request,
    env: &Env,
    request_id: &str,
) -> Result<Response> {
    // Reuse the Access-protected route and SQLite binding, with a separate database.
    let reader = env
        .durable_object("BOARD")?
        .id_from_name("personal-blogs")?
        .get_stub()?;
    let url = req.url()?;
    let mut target = format!("https://blogs.internal{}", req.path());
    if let Some(query) = url.query() {
        target.push('?');
        target.push_str(query);
    }
    let method = req.method();
    let mut init = RequestInit::new();
    init.with_method(method.clone());
    let headers = Headers::new();
    headers.set("X-Kanban-Request-Id", request_id)?;
    for name in ["Content-Type", "X-Feed-Url", "X-Feed-Id"] {
        if let Some(value) = req.headers().get(name)? {
            headers.set(name, &value)?;
        }
    }
    if method != Method::Get {
        let bytes = req.bytes().await?;
        init.with_body(Some(js_sys::Uint8Array::from(bytes.as_slice()).into()));
    }
    init.with_headers(headers);
    reader
        .fetch_with_request(Request::new_with_init(&target, &init)?)
        .await
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "snake_case", deny_unknown_fields)]
enum Action {
    Subscribe {
        url: String,
        #[serde(default)]
        allow_syndication: bool,
    },
    Refresh { id: String },
    Remove { id: String },
    Read { id: String, read: bool },
}

#[derive(Deserialize, Serialize)]
struct Subscription {
    id: String,
    title: String,
    updated: i64,
}

#[derive(Deserialize, Serialize)]
struct Article {
    id: String,
    feed: String,
    title: String,
    link: String,
    published: i64,
    read: i64,
    paid: i64,
    preview: String,
}

#[derive(Deserialize)]
struct Address {
    url: String,
    allow_syndication: i64,
}

#[derive(Deserialize)]
struct Id {
    id: String,
}

#[derive(Deserialize, Serialize)]
struct Content {
    body: String,
}

fn missing() -> Result<Response> {
    api_error(
        404,
        "not_found",
        "This item is no longer available. Refresh the reader.",
    )
}

fn fetch_error(
    error: feed::FetchError,
    url: &Url,
    request_id: &str,
    operation: &str,
) -> Result<Response> {
    let failure_kind = match &error {
        feed::FetchError::Challenge => "publisher_challenge",
        feed::FetchError::Syndication => "syndication_unavailable",
        feed::FetchError::Publisher(_) => "invalid_publisher_feed",
        feed::FetchError::Temporary { failure_kind, .. } => failure_kind,
    };
    let upstream_status = match &error {
        feed::FetchError::Temporary {
            upstream_status, ..
        } => *upstream_status,
        _ => None,
    };
    observability::log(
        if matches!(&error, feed::FetchError::Challenge | feed::FetchError::Publisher(_)) {
            observability::Level::Info
        } else {
            observability::Level::Warning
        },
        serde_json::json!({
            "event": "blog_feed_fetch_failed",
            "component": "blogs",
            "operation": operation,
            "failure_kind": failure_kind,
            "upstream_status": upstream_status,
            "request_id": request_id,
        }),
    );
    match error {
        feed::FetchError::Challenge => api_error(
            422,
            "feed_challenge",
            "The publisher requires browser verification for this feed.",
        ),
        feed::FetchError::Syndication => {
            // The browser can fetch the same Atom feed over CORS.
            let response = Response::from_json(&serde_json::json!({
                "error": "syndication_error",
                "message": "Couldn’t load this feed. Try again later.",
                "feed_url": url.as_str(),
            }))?;
            no_store(response.with_status(422))
        }
        feed::FetchError::Publisher(message) => api_error(422, "feed_error", message),
        feed::FetchError::Temporary {
            message,
            retry_after,
            ..
        } => {
            let mut response = api_error(422, "feed_unavailable", message)?;
            if let Some(value) = retry_after {
                response.headers_mut().set("Retry-After", value.trim())?;
            }
            Ok(response)
        }
    }
}

impl Board {
    pub(super) async fn blogs_request(&self, req: &mut Request) -> Result<Response> {
        let request_id = req
            .headers()
            .get("X-Kanban-Request-Id")?
            .unwrap_or_else(|| "unavailable".to_string());
        self.sql.exec("CREATE TABLE IF NOT EXISTS feeds (
            id TEXT PRIMARY KEY, url TEXT NOT NULL UNIQUE, title TEXT NOT NULL, updated INTEGER NOT NULL,
            allow_syndication INTEGER NOT NULL DEFAULT 0
        )", None)?;
        self.sql.exec(
            "CREATE TABLE IF NOT EXISTS articles (
            id TEXT PRIMARY KEY, feed TEXT NOT NULL REFERENCES feeds(id) ON DELETE CASCADE,
            title TEXT NOT NULL, link TEXT NOT NULL, published INTEGER NOT NULL,
            read INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL, paid INTEGER NOT NULL DEFAULT 0
        )",
            None,
        )?;
        self.sql.exec(
            "CREATE TABLE IF NOT EXISTS dismissed_articles (
            id TEXT PRIMARY KEY
        )",
            None,
        )?;
        // Old versions retained read article bodies. Convert them to small
        // feed-entry markers so refreshes cannot put those articles back.
        self.sql.exec(
            "INSERT OR IGNORE INTO dismissed_articles(id)
             SELECT id FROM articles WHERE read=1",
            None,
        )?;
        self.sql.exec("DELETE FROM articles WHERE read=1", None)?;
        self.sql.exec(
            "CREATE INDEX IF NOT EXISTS articles_by_feed ON articles(feed, published DESC)",
            None,
        )?;

        // Existing preview libraries predate access labels. Refresh their feeds
        // once to recover the item categories without discarding read status.
        #[derive(Deserialize)]
        struct Column {
            name: String,
        }
        let feed_columns: Vec<Column> = self
            .sql
            .exec("PRAGMA table_info(feeds)", None)?
            .to_array()?;
        if !feed_columns
            .iter()
            .any(|column| column.name == "allow_syndication")
        {
            self.sql.exec(
                "ALTER TABLE feeds ADD COLUMN allow_syndication INTEGER NOT NULL DEFAULT 0",
                None,
            )?;
        }
        let columns: Vec<Column> = self
            .sql
            .exec("PRAGMA table_info(articles)", None)?
            .to_array()?;
        if !columns.iter().any(|column| column.name == "paid") {
            self.sql.exec(
                "ALTER TABLE articles ADD COLUMN paid INTEGER NOT NULL DEFAULT 0",
                None,
            )?;
            self.sql.exec("UPDATE feeds SET updated=0", None)?;
        }

        let path = req.path();
        if req.method() == Method::Get {
            if path == PATH {
                let feeds: Vec<Subscription> = self
                    .sql
                    .exec(
                        "SELECT id,title,updated FROM feeds ORDER BY title COLLATE NOCASE",
                        None,
                    )?
                    .to_array()?;
                let articles: Vec<Article> = self
                    .sql
                    .exec(
                        "SELECT id,feed,title,link,published,read,paid,substr(body,1,600) AS preview
                     FROM articles ORDER BY published DESC, rowid DESC",
                        None,
                    )?
                    .to_array()?;
                return no_store(Response::from_json(
                    &serde_json::json!({ "feeds": feeds, "articles": articles }),
                )?);
            }
            if let Some(id) = path.strip_prefix(ARTICLE_PREFIX) {
                let mut rows: Vec<Content> = self
                    .sql
                    .exec(
                        "SELECT body FROM articles WHERE id=?",
                        Some(vec![id.into()]),
                    )?
                    .to_array()?;
                if let Some(content) = rows.pop() {
                    return no_store(Response::from_json(&content)?);
                }
            }
            return missing();
        }
        if req.method() == Method::Post && path == "/kanban/api/blogs/syndicated" {
            return self.import_syndicated(req, &request_id).await;
        }
        if path != PATH || req.method() != Method::Post {
            return missing();
        }
        let Some(action) = read_small_json::<Action>(req).await? else {
            return api_error(400, "invalid_request", "Invalid reader request.");
        };
        match action {
            Action::Read { id, read } => {
                if !read {
                    return api_error(
                        409,
                        "already_dismissed",
                        "Read articles are removed and cannot be restored from the reader.",
                    );
                }
                return self.transaction_sync(move |reader| {
                    if reader
                        .sql
                        .exec(
                            "INSERT OR IGNORE INTO dismissed_articles(id)
                         SELECT id FROM articles WHERE id=?",
                            Some(vec![id.clone().into()]),
                        )?
                        .rows_written()
                        == 0
                    {
                        return missing();
                    }
                    reader
                        .sql
                        .exec("DELETE FROM articles WHERE id=?", Some(vec![id.into()]))?;
                    no_store(Response::from_json(&serde_json::json!({ "ok": true }))?)
                });
            }
            Action::Remove { id } => {
                self.sql
                    .exec("DELETE FROM feeds WHERE id=?", Some(vec![id.into()]))?;
            }
            Action::Subscribe {
                url,
                allow_syndication,
            } => {
                let Some(mut url) = Url::parse(url.trim()).ok().filter(feed::valid_url) else {
                    return api_error(400, "invalid_url", "Use a public HTTPS feed URL.");
                };
                url.set_fragment(None);
                return self.import(new_id()?, url, true, allow_syndication, &request_id).await;
            }
            Action::Refresh { id } => {
                let mut rows: Vec<Address> = self
                    .sql
                    .exec(
                        "SELECT url,allow_syndication FROM feeds WHERE id=?",
                        Some(vec![id.clone().into()]),
                    )?
                    .to_array()?;
                let Some(address) = rows.pop() else {
                    return missing();
                };
                let Ok(url) = Url::parse(&address.url) else {
                    return missing();
                };
                return self.import(id, url, false, address.allow_syndication != 0, &request_id).await;
            }
        }
        no_store(Response::from_json(&serde_json::json!({ "ok": true }))?)
    }

    async fn import_syndicated(
        &self,
        req: &mut Request,
        request_id: &str,
    ) -> Result<Response> {
        let Some(url) = req.headers().get("X-Feed-Url")?
            .and_then(|value| Url::parse(&value).ok())
            .filter(|url| feed::valid_url(url) && url.fragment().is_none())
        else {
            return api_error(400, "invalid_url", "Use a public HTTPS feed URL.");
        };
        let refresh_id = req.headers().get("X-Feed-Id")?;
        let feed = match feed::read_feed(req.stream(), &url).await {
            Ok(feed) => feed,
            Err(error) => return fetch_error(error, &url, &request_id, "syndicated_import"),
        };
        let custom_url = !feed::public_endpoint(&url);
        match refresh_id {
            Some(id) => self.save_feed(id, url, false, false, feed),
            None => self.save_feed(new_id()?, url, true, custom_url, feed),
        }
    }

    async fn import(
        &self,
        id: String,
        url: Url,
        subscribe: bool,
        allow_syndication: bool,
        request_id: &str,
    ) -> Result<Response> {
        let feed = match feed::fetch(url.clone(), allow_syndication).await {
            Ok(feed) => feed,
            Err(error) => return fetch_error(
                error,
                &url,
                &request_id,
                if subscribe { "direct_subscription" } else { "direct_refresh" },
            ),
        };
        self.save_feed(id, url, subscribe, allow_syndication, feed)
    }

    fn save_feed(
        &self,
        id: String,
        url: Url,
        subscribe: bool,
        allow_syndication: bool,
        feed: feed::Feed,
    ) -> Result<Response> {
        self.transaction_sync(move |reader| {
            // The subscription may have changed while the publisher was responding.
            if subscribe {
                if reader.sql.exec(
                    "INSERT OR IGNORE INTO feeds(id,url,title,updated,allow_syndication) VALUES(?,?,?,?,?)",
                    Some(vec![id.clone().into(), url.to_string().into(), feed.title.into(), now_ms().into(), i64::from(allow_syndication).into()])
                )?.rows_written() == 0 {
                    return api_error(409, "duplicate", "You already follow this feed.");
                }
            } else if reader.sql.exec(
                "UPDATE feeds SET title=?,updated=? WHERE id=? AND url=?",
                Some(vec![feed.title.into(), now_ms().into(), id.clone().into(), url.to_string().into()])
            )?.rows_written() == 0 {
                return missing();
            }

            for entry in feed.entries.into_iter().rev() {
                let key = format!("{:x}", Sha256::digest(format!("{id}:{}", entry.key)));
                let dismissed: Vec<Id> = reader.sql.exec(
                    "SELECT id FROM dismissed_articles WHERE id=?",
                    Some(vec![key.clone().into()]),
                )?.to_array()?;
                if dismissed.iter().any(|item| !item.id.is_empty()) { continue; }
                reader.sql.exec(
                    "INSERT INTO articles(id,feed,title,link,published,body,paid) VALUES(?,?,?,?,?,?,?)
                     ON CONFLICT(id) DO UPDATE SET title=excluded.title, link=excluded.link,
                       published=excluded.published, body=excluded.body, paid=excluded.paid
                     WHERE title<>excluded.title OR link<>excluded.link OR published<>excluded.published OR body<>excluded.body OR paid<>excluded.paid",
                    Some(vec![key.into(), id.clone().into(), entry.title.into(), entry.link.into(),
                        entry.published.into(), entry.body.into(), (entry.paid as i64).into()])
                )?;
            }
            reader.sql.exec(
                "DELETE FROM articles WHERE id IN (SELECT id FROM articles WHERE feed=?
                 ORDER BY published DESC, rowid DESC LIMIT -1 OFFSET 100)",
                Some(vec![id.clone().into()])
            )?;
            no_store(Response::from_json(&serde_json::json!({ "id": id }))?)
        })
    }
}
