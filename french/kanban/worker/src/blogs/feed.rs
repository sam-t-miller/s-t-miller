use futures_util::{
    future::{select, Either},
    StreamExt,
};
use roxmltree::{Document, Node, ParsingOptions};
use std::time::Duration;
use worker::{
    AbortController, AbortSignal, ByteStream, Delay, Fetch, Request, RequestInit, RequestRedirect,
    Response, Url,
};

pub struct Feed {
    pub title: String,
    pub entries: Vec<Entry>,
}

pub struct Entry {
    pub key: String,
    pub title: String,
    pub link: String,
    pub published: i64,
    pub body: String,
    pub paid: bool,
}

const INVALID: &str = "That address didn’t return a readable RSS or Atom feed. Check the feed URL.";
const UNAVAILABLE: &str = "Couldn’t fetch this feed. Check the address or try again later.";
const SYNDICATION_URL: &str = "https://api.rss2json.com/v1/api.json";

pub enum FetchError {
    Challenge,
    Syndication,
    Publisher(&'static str),
    Temporary {
        message: &'static str,
        retry_after: Option<String>,
        failure_kind: &'static str,
        upstream_status: Option<u16>,
    },
}

impl From<&'static str> for FetchError {
    fn from(message: &'static str) -> Self {
        Self::Publisher(message)
    }
}

pub fn valid_url(url: &Url) -> bool {
    url.scheme() == "https"
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
        && url.domain().is_some_and(|domain| {
            let host = domain.trim_end_matches('.');
            host.contains('.')
                && !["localhost", "local", "internal", "home.arpa", "stmiller.me"]
                    .iter()
                    .any(|suffix| host == *suffix || host.ends_with(&format!(".{suffix}")))
        })
}

// Only share conventional public endpoints automatically. Custom paths and
// query strings can contain private subscription tokens.
pub fn public_endpoint(url: &Url) -> bool {
    url.query().is_none()
        && matches!(
            url.path().trim_end_matches('/'),
            "/feed" | "/feed.xml" | "/rss" | "/rss.xml" | "/atom" | "/atom.xml" | "/index.xml"
        )
}

pub async fn fetch(url: Url, allow_syndication: bool) -> Result<Feed, FetchError> {
    let controller = AbortController::default();
    let timeout = Delay::from(Duration::from_secs(15));
    let signal = controller.signal();
    let direct = Box::pin(download(url.clone(), &signal));
    let deadline = match select(direct, Box::pin(timeout)).await {
        Either::Left((Err(FetchError::Challenge), remaining))
            if allow_syndication || public_endpoint(&url) =>
        {
            remaining
        }
        Either::Left((result, _)) => return result,
        Either::Right(_) => {
            controller.abort();
            return Err(FetchError::Temporary {
                message: "The feed request timed out. Try refreshing later.",
                retry_after: None,
                failure_kind: "timeout",
                upstream_status: None,
            });
        }
    };

    // A stalled syndication request should also hand off to the browser.
    let syndicated = Box::pin(download_syndicated(&url, &signal));
    let result = match select(syndicated, deadline).await {
        Either::Left((
            Err(
                error @ FetchError::Temporary {
                    retry_after: Some(_),
                    ..
                },
            ),
            _,
        )) => Err(error),
        Either::Left((result, _)) => result.map_err(|_| FetchError::Syndication),
        Either::Right(_) => {
            controller.abort();
            Err(FetchError::Syndication)
        }
    };
    result
}

async fn request(url: &Url, signal: &AbortSignal) -> Result<Response, FetchError> {
    // Start with fresh headers so the reader's cookies and Access identity stay private.
    let mut init = RequestInit::new();
    init.with_redirect(RequestRedirect::Manual);
    let request = Request::new_with_init(url.as_str(), &init).map_err(|_| INVALID)?;
    Fetch::Request(request)
        .send_with_signal(signal)
        .await
        .map_err(|_| temporary(None))
}

fn temporary(response: Option<&Response>) -> FetchError {
    let retry_after = response.and_then(|response| {
        response
            .headers()
            .get("Retry-After")
            .ok()
            .flatten()
            .or_else(|| (response.status_code() == 429).then(|| "5".to_owned()))
    });
    FetchError::Temporary {
        message: UNAVAILABLE,
        retry_after,
        failure_kind: match response.map(Response::status_code) {
            Some(429) => "rate_limited",
            Some(408) => "upstream_timeout",
            Some(_) => "upstream_server_error",
            None => "network_error",
        },
        upstream_status: response.map(Response::status_code),
    }
}

async fn download(mut url: Url, signal: &AbortSignal) -> Result<Feed, FetchError> {
    for _ in 0..=4 {
        if !valid_url(&url) {
            return Err("Use a public HTTPS feed URL.".into());
        }
        let mut response = request(&url, signal).await?;
        if response
            .headers()
            .get("cf-mitigated")
            .ok()
            .flatten()
            .as_deref()
            == Some("challenge")
        {
            return Err(FetchError::Challenge);
        }
        match response.status_code() {
            301 | 302 | 303 | 307 | 308 => {
                let location = response
                    .headers()
                    .get("Location")
                    .ok()
                    .flatten()
                    .ok_or(UNAVAILABLE)?;
                url = url.join(&location).map_err(|_| INVALID)?;
                continue;
            }
            200 => return read_feed(response.stream(), &url).await,
            408 | 429 | 500..=599 => return Err(temporary(Some(&response))),
            401 | 403 => return Err("The publisher denied access to this feed.".into()),
            _ => return Err(UNAVAILABLE.into()),
        }
    }
    Err(UNAVAILABLE.into())
}

async fn download_syndicated(url: &Url, signal: &AbortSignal) -> Result<Feed, FetchError> {
    let mut endpoint = Url::parse(SYNDICATION_URL).map_err(|_| UNAVAILABLE)?;
    endpoint
        .query_pairs_mut()
        .append_pair("rss_url", url.as_str())
        .append_pair("format", "xml");
    let mut response = request(&endpoint, signal).await?;
    match response.status_code() {
        200 => read_feed(response.stream(), url).await,
        408 | 429 | 500..=599 => Err(temporary(Some(&response))),
        _ => Err(UNAVAILABLE.into()),
    }
}

pub async fn read_feed(stream: worker::Result<ByteStream>, base: &Url) -> Result<Feed, FetchError> {
    let mut stream = stream.map_err(|_| INVALID)?;
    let mut bytes = Vec::new();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|_| temporary(None))?;
        if bytes.len() + chunk.len() > 5 * 1024 * 1024 {
            return Err("This feed exceeds the 5 MB limit.".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(parse(
        std::str::from_utf8(&bytes).map_err(|_| INVALID)?,
        base,
    )?)
}

fn field<'a>(parent: Node<'a, '_>, names: &[&str]) -> Option<&'a str> {
    names.iter().find_map(|name| {
        parent
            .children()
            .filter(|node| node.tag_name().name() == *name)
            .flat_map(|node| node.children().filter(|part| part.is_text()))
            .filter_map(|part| part.text())
            .map(str::trim)
            .find(|text| !text.is_empty())
    })
}

// RSS publishers often split CDATA around embedded markup. Atom can also
// supply XHTML elements instead of an escaped HTML string.
fn article_body(node: Node<'_, '_>, xml: &str) -> String {
    for name in ["encoded", "content", "description", "summary"] {
        for field in node
            .children()
            .filter(|child| child.tag_name().name() == name)
        {
            let mut body = String::new();
            for child in field.children() {
                if child.is_element() {
                    body.push_str(&xml[child.range()]);
                } else if child.is_text() {
                    body.push_str(child.text().unwrap_or_default());
                }
            }
            if !body.trim().is_empty() {
                return body.trim().chars().take(400_000).collect();
            }
        }
    }
    String::new()
}

// Missing access metadata means unknown. An excerpt or a generic subscription
// link alone says nothing about whether the original article is free.
fn is_paid(node: Node<'_, '_>, link: &Url, body: &str) -> bool {
    if let Some(value) = field(node, &["isAccessibleForFree"]) {
        match value.to_ascii_lowercase().as_str() {
            "false" | "0" => return true,
            "true" | "1" => return false,
            _ => (),
        }
    }
    if field(node, &["isPaid", "paid"])
        .is_some_and(|value| value.eq_ignore_ascii_case("true") || value == "1")
    {
        return true;
    }

    for category in node
        .children()
        .filter(|n| n.tag_name().name() == "category")
    {
        let term = category
            .attribute("term")
            .or_else(|| category.text())
            .unwrap_or_default();
        match term.trim().to_ascii_lowercase().as_str() {
            "paid" | "paid only" | "paid subscribers only" | "paid-only" | "paywalled" => {
                return true
            }
            // Stratechery also publishes full, public posts in Daily Update.
            // Paid entries repeat just the description inside a paragraph.
            "daily update" | "interviews"
                if matches!(
                    link.host_str(),
                    Some("stratechery.com" | "www.stratechery.com")
                ) =>
            {
                if field(node, &["description"])
                    .is_some_and(|summary| body == summary || body == format!("<p>{summary}</p>"))
                {
                    return true;
                }
            }
            _ => (),
        }
    }

    let lower = body.to_ascii_lowercase();
    [
        "this post is for paid subscribers",
        "this article is for paid subscribers",
        "this post is for paying subscribers",
        "this post is for paying members only",
        "upgrade to paid to read",
        "subscribe to stratechery plus for full access",
    ]
    .iter()
    .any(|notice| lower.contains(notice))
}

// RSS enclosures, Atom enclosure links and Media RSS may carry the only
// copy of a post's photo or video. Prefer the publisher's inline placement.
fn include_enclosures(node: Node<'_, '_>, base: &Url, body: &mut String) {
    let markup = body.to_ascii_lowercase();
    let mut image = markup.contains("<img");
    let mut video = markup.contains("<video") || markup.contains("<iframe");
    for child in node.children().filter(Node::is_element) {
        let href = match child.tag_name().name() {
            "link" if child.attribute("rel") == Some("enclosure") => child.attribute("href"),
            "enclosure" => child.attribute("url"),
            "content" if child.tag_name().namespace() == Some("http://search.yahoo.com/mrss/") => {
                child.attribute("url")
            }
            _ => continue,
        };
        let Some(url) = href
            .and_then(|href| base.join(href).ok())
            .filter(|url| valid_url(url) && url.as_str().len() <= 4096)
        else {
            continue;
        };
        let kind = child
            .attribute("medium")
            .or_else(|| child.attribute("type"))
            .unwrap_or_default();
        let src = url.as_str().replace('&', "&amp;").replace('"', "&quot;");
        match kind.split('/').next() {
            Some("image") if !image => {
                body.push_str(&format!(r#"<img src="{src}" alt="">"#));
                image = true;
            }
            Some("video") if !video => {
                body.push_str(&format!(r#"<video src="{src}"></video>"#));
                video = true;
            }
            _ => (),
        }
    }
}

fn parse(xml: &str, base: &Url) -> Result<Feed, &'static str> {
    let document = Document::parse_with_options(
        xml,
        ParsingOptions {
            nodes_limit: 100_000,
            ..Default::default()
        },
    )
    .map_err(|_| INVALID)?;
    let root = document.root_element();
    let (channel, item) = match root.tag_name().name() {
        "rss" => (
            root.children()
                .find(|n| n.has_tag_name("channel"))
                .ok_or(INVALID)?,
            "item",
        ),
        "feed" => (root, "entry"),
        _ => return Err(INVALID),
    };
    let title = field(channel, &["title"]).unwrap_or(base.host_str().unwrap_or("Feed"));
    let mut entries = Vec::new();
    for node in channel.children().filter(|n| n.tag_name().name() == item) {
        let href = field(node, &["link"])
            .or_else(|| {
                node.children()
                    .filter(|n| {
                        n.tag_name().name() == "link"
                            && n.attribute("rel").unwrap_or("alternate") == "alternate"
                    })
                    .find_map(|n| n.attribute("href"))
            })
            .or_else(|| field(node, &["guid"]).filter(|value| value.starts_with("https://")));
        let Some(link) = href
            .and_then(|href| base.join(href).ok())
            .filter(|url| matches!(url.scheme(), "http" | "https") && url.as_str().len() <= 4096)
        else {
            continue;
        };
        let key = field(node, &["guid", "id"])
            .unwrap_or(link.as_str())
            .to_owned();
        let published = field(node, &["pubDate", "published", "date", "updated"])
            .map(|date| js_sys::Date::parse(date) as i64)
            .unwrap_or(0);
        let mut body = article_body(node, xml);
        let paid = is_paid(node, &link, &body);
        include_enclosures(node, base, &mut body);
        entries.push(Entry {
            paid,
            key,
            title: field(node, &["title"])
                .unwrap_or("Untitled article")
                .chars()
                .take(512)
                .collect(),
            link: link.into(),
            published,
            body,
        });
    }
    if entries.is_empty() && channel.children().any(|n| n.tag_name().name() == item) {
        return Err(INVALID);
    }
    entries.sort_by_key(|entry| std::cmp::Reverse(entry.published));
    entries.truncate(100);
    Ok(Feed {
        title: title.chars().take(160).collect(),
        entries,
    })
}
