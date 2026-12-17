use futures_util::{
    future::{select, Either},
    StreamExt,
};
use roxmltree::{Document, Node, ParsingOptions};
use std::time::Duration;
use worker::{
    AbortController, AbortSignal, Delay, Fetch, Request, RequestInit, RequestRedirect, Url,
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
}

const INVALID: &str = "That address didn’t return a readable RSS or Atom feed. Check the feed URL.";
const UNAVAILABLE: &str = "Couldn’t fetch this feed. Check the address or try again later.";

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

pub async fn fetch(url: Url) -> Result<Feed, &'static str> {
    let controller = AbortController::default();
    let timeout = Delay::from(Duration::from_secs(15));
    match select(
        Box::pin(download(url, controller.signal())),
        Box::pin(timeout),
    )
    .await
    {
        Either::Left((result, _)) => result,
        Either::Right(_) => {
            controller.abort();
            Err("The publisher took too long to respond. Try refreshing later.")
        }
    }
}

async fn download(mut url: Url, signal: AbortSignal) -> Result<Feed, &'static str> {
    for _ in 0..=4 {
        if !valid_url(&url) {
            return Err("Use a public HTTPS feed URL.");
        }
        // Never forward the reader's cookies or Access headers to publishers.
        let mut init = RequestInit::new();
        init.with_redirect(RequestRedirect::Manual);
        let request = Request::new_with_init(url.as_str(), &init).map_err(|_| INVALID)?;
        let mut response = Fetch::Request(request)
            .send_with_signal(&signal)
            .await
            .map_err(|_| UNAVAILABLE)?;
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
            200 => (),
            _ => return Err(UNAVAILABLE),
        }

        let mut stream = response.stream().map_err(|_| INVALID)?;
        let mut bytes = Vec::new();
        while let Some(chunk) = stream.next().await {
            let chunk = chunk.map_err(|_| UNAVAILABLE)?;
            if bytes.len() + chunk.len() > 5 * 1024 * 1024 {
                return Err("This feed exceeds the 5 MB limit.");
            }
            bytes.extend_from_slice(&chunk);
        }
        return parse(std::str::from_utf8(&bytes).map_err(|_| INVALID)?, &url);
    }
    Err(UNAVAILABLE)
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
        entries.push(Entry {
            key,
            title: field(node, &["title"])
                .unwrap_or("Untitled article")
                .chars()
                .take(512)
                .collect(),
            link: link.into(),
            published,
            body: article_body(node, xml),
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
