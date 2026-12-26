use super::*;

pub const NETWORK_KEYS: [&str; 4] = [
    "torrent_proxy", "mirror_aniliberty", "mirror_rutor", "mirror_rutracker",
];
const ANI: &str = "https://anilibria.top";
const RUTOR: &str = "https://rutor.info";
const TRACKER: &str = "http://rutracker.ru";
const HINT: &str = "Проверьте подключение, включите VPN/прокси или укажите рабочее зеркало в Настройках → Торренты.";

fn origin(raw: &str) -> Option<url::Url> {
    let raw = raw.trim();
    let (scheme, host) = raw.strip_suffix('/').unwrap_or(raw).split_once("://")?;
    if !matches!(scheme, "http" | "https")
        || host.is_empty() || host.ends_with(':') || host.contains(['/', '\\', '@', '?', '#'])
        || host.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return None;
    }
    let url = url::Url::parse(raw).ok()?;
    (url.has_host() && url.port() != Some(0)).then_some(url)
}

fn proxy(raw: &str) -> Result<Option<ureq::Proxy>> {
    if raw.trim().is_empty() {
        return Ok(None);
    }
    let message = "Прокси для торрентов: укажите HTTP-прокси без логина и пароля, например http://127.0.0.1:2080";
    let url = origin(raw).filter(|u| u.scheme() == "http").context(message)?;
    let address = format!("http://{}:{}", url.host_str().unwrap(), url.port().unwrap_or(80));
    Ok(Some(ureq::Proxy::new(address).map_err(|_| anyhow::anyhow!(message))?))
}

fn mirror(raw: &str, default: &str) -> Result<url::Url> {
    origin(if raw.trim().is_empty() { default } else { raw })
        .context("Укажите адрес зеркала с http:// или https:// без пути, параметров и пароля")
}

pub fn validate_network_setting(key: &str, value: &V) -> Result<()> {
    let raw = value.as_str().context("Адрес должен быть строкой")?;
    if key == "torrent_proxy" {
        proxy(raw)?;
    } else if !raw.trim().is_empty() {
        mirror(raw, raw).map_err(|e| anyhow::anyhow!("{}: {e}", key.trim_start_matches("mirror_")))?;
    }
    Ok(())
}

fn torrent_builder(settings: &V) -> Result<ureq::AgentBuilder> {
    let builder = http_builder().try_proxy_from_env(false);
    Ok(match proxy(s(&settings["torrent_proxy"]))? {
        Some(proxy) => builder.proxy(proxy),
        None => builder,
    })
}

fn torrent_agent(settings: &V) -> Result<ureq::Agent> {
    if s(&settings["torrent_proxy"]).trim().is_empty() {
        return Ok(HTTP.clone());
    }
    Ok(torrent_builder(settings)?.build())
}

// Never echo request URLs, query strings or the native TLS error chain.
fn source_error(source: &str, error: &anyhow::Error) -> String {
    let detail = error.to_string().to_lowercase();
    let reason = if let Some(ureq::Error::Status(code, _)) = error.downcast_ref::<ureq::Error>() {
        format!("сервер вернул HTTP {code}")
    } else if error.chain().any(|e| e.downcast_ref::<std::io::Error>()
        .is_some_and(|io| io.kind() == std::io::ErrorKind::TimedOut || io.raw_os_error() == Some(10060)))
        || ["10060", "timed out", "timeout", "time out"].iter().any(|t| detail.contains(t))
    {
        "нет ответа от сервера (таймаут / блокировка)".into()
    } else if detail.contains("tls") || detail.contains("certificate") {
        "не удалось установить защищённое соединение".into()
    } else if error.is::<ureq::Error>() || error.is::<std::io::Error>() {
        "нет ответа от сервера".into()
    } else if detail == "файл слишком большой" {
        "файл слишком большой".into()
    } else {
        "неожиданный ответ сервера (возможна блокировка)".into()
    };
    format!("{source}: {reason}")
}

fn nyaa_anime_feed(title: &str) -> url::Url {
    let mut feed = url::Url::parse("https://nyaa.si/?page=rss&c=1_0&f=0").unwrap();
    feed.query_pairs_mut().append_pair("q", title);
    feed
}

pub fn upgrade_library_feeds(feeds: &mut [V]) {
    for feed in feeds {
        if n(&feed["anime_id"]) <= 0 {
            continue;
        }
        let address = s(&feed["url"]);
        let Some(query) = address.strip_prefix("https://nyaa.si/?page=rss&c=1_2&f=0&q=") else {
            continue;
        };
        if !query.is_empty() && !query.contains(['&', '#']) {
            feed["url"] = json!(format!("https://nyaa.si/?page=rss&c=1_0&f=0&q={query}"));
        }
    }
}
fn url(v: &V) -> Result<url::Url> {
    let u = url::Url::parse(s(v))?;
    ensure!(
        matches!(u.scheme(), "http" | "https"),
        "Нужна HTTP(S) ссылка"
    );
    Ok(u)
}
fn bytes(resp: ureq::Response) -> Result<Vec<u8>> {
    let mut buf = vec![];
    resp.into_reader().take(16_000_001).read_to_end(&mut buf)?;
    ensure!(buf.len() <= 16_000_000, "Файл слишком большой");
    Ok(buf)
}
fn has_russian_audio(title: &str) -> bool {
    static AUDIO: LazyLock<regex::Regex> = LazyLock::new(|| {
        regex::Regex::new(concat!(
            r"(?ix)",
            r"\b(?:rus(?:sian)?|рус(?:ский|ская)?)\s*[-:–]?\s*(?:dub(?:bed)?|audio|озвучка|дубляж|звук|аудио)\b",
            r"|\b(?:dub|audio|озвучка|дубляж|звук|аудио)\s*[-:–]?\s*(?:rus(?:sian)?|рус(?:ский|ская)?)\b",
            r"|[\[(]\s*(?:(?:jpn|jap|eng)\s*[+,/|]\s*)*(?:rus|russian|рус)",
            r"(?:\s*\(int\))?(?:\s*[+,/|]\s*(?:jpn|jap|eng)(?:\s*\+\s*sub)?)*\s*[\])]",
            r"|\b(?:AniLibria|AniLiberty|AniDub|AniFilm|Studio[\s._-]*Band|",
            r"Dream[\s._-]*Cast|Shiza[\s._-]*Project|Ani[\s._-]*Maunt|",
            r"Анилибрия|Анилиберти|Анидаб|Анифильм|Студийная[\s._-]*банда|",
            r"Дримкаст|Шиза[\s._-]*проект|Анимаунт)\b"
        )).unwrap()
    });
    AUDIO.is_match(title)
}

fn matches_audio(release: &V, russian_only: bool) -> bool {
    !russian_only || release["russian_audio"] == true || has_russian_audio(s(&release["title"]))
}

fn rss_entries(agent: &ureq::Agent, feed: &V, address: &url::Url) -> Result<Vec<V>> {
    let buf = bytes(agent.get(address.as_str()).call()?)?;
    let doc = roxmltree::Document::parse(std::str::from_utf8(&buf)?)?;
    ensure!(
        matches!(doc.root_element().tag_name().name(), "rss" | "feed" | "RDF"),
        "Ответ не похож на RSS"
    );
    let filters = &feed["filters"];
    let mut result = vec![];
    for node in doc
        .descendants()
        .filter(|x| matches!(x.tag_name().name(), "item" | "entry"))
        .take(500)
    {
        let field = |key: &str| {
            node.children()
                .find(|x| x.tag_name().name() == key)
                .and_then(|x| x.text().or_else(|| x.attribute("href")))
                .unwrap_or("")
                .trim()
        };
        let title = field("title");
        let seeds = field("seeders").parse::<i64>().unwrap_or(-1);
        if !matches_feed(filters, title, seeds) {
            continue;
        }
        let link = field("link");
        let torrent = node
            .children()
            .find(|x| x.has_tag_name("enclosure"))
            .and_then(|x| x.attribute("url"))
            .unwrap_or(link);
        let guid = if field("guid").is_empty() {
            torrent
        } else {
            field("guid")
        };
        if guid.is_empty() {
            continue;
        }
        let r = detector::analyze(title);
        let aid = if n(&feed["anime_id"]) > 0 {
            feed["anime_id"].clone()
        } else if r["ambiguous"] == false {
            r["best"]["id"].clone()
        } else {
            V::Null
        };
        result.push(json!({"feed_id":feed["id"],"guid":guid,"title":title,"episode":r["parsed"]["episode"],"anime_id":aid,"is_special":r["parsed"]["is_special"],"size":field("size"),"seeders":seeds,"torrent_url":torrent,"page_url":if field("guid").starts_with("http"){field("guid")}else{link}}));
    }
    Ok(result)
}

fn matches_feed(filters: &V, title: &str, seeds: i64) -> bool {
    static BATCH: LazyLock<regex::Regex> =
        LazyLock::new(|| regex::Regex::new(r"\b\d{1,3}\s*[-–]\s*\d{1,3}\b").unwrap());
    let lower = title.to_lowercase();
    let contains = |term: &V| lower.contains(&s(term).to_lowercase());
    !title.is_empty()
        && !arr(&filters["exclude"]).iter().any(contains)
        && arr(&filters["include"]).iter().all(contains)
        && (n(&filters["min_seeders"]) <= 0 || seeds >= n(&filters["min_seeders"]))
        && !(filters["exclude_batch"] == true
            && (BATCH.is_match(title)
                || ["batch", "complete", "полный сезон"]
                    .iter()
                    .any(|k| lower.contains(k))))
}

fn search_title(anime: &V) -> String {
    s(&anime["title"])
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
}

fn aniliberty_entries(agent: &ureq::Agent, base: &url::Url, feed: &V, anime: &V) -> Result<Vec<V>> {
    let mut search = base.join("api/v1/app/search/releases")?;
    search
        .query_pairs_mut()
        .append_pair("query", &search_title(anime));
    let result: V = serde_json::from_slice(&bytes(agent.get(search.as_str()).call()?)?)?;
    let releases = result.as_array().context("Неожиданный ответ AniLiberty")?;
    let service_id = n(&anime["service_id"]);
    let Some(release) = releases.iter().find(|r| {
        let shiki_id = n(&r["shikimori"]["id"]);
        if service_id > 0 && shiki_id > 0 {
            service_id == shiki_id
        } else {
            !s(&r["name"]["main"]).is_empty()
                && s(&r["name"]["main"]).to_lowercase() == s(&anime["title"]).to_lowercase()
        }
    }) else {
        return Ok(vec![]);
    };
    let id = n(&release["id"]);
    ensure!(id > 0, "Некорректный ID AniLiberty");
    let address = base.join(&format!("api/v1/anime/torrents/rss/release/{id}"))?;
    let mut rows = rss_entries(agent, feed, &address)?;
    let original = url::Url::parse(ANI)?;
    for row in &mut rows {
        if base != &original
            && let Ok(link) = original.join(s(&row["torrent_url"]))
            && link.origin() == original.origin()
        {
            row["torrent_url"] = json!(format!("{}{}", base.origin().ascii_serialization(), &link[url::Position::BeforePath..]));
        }
        row["source"] = json!("AniLiberty");
        row["russian_audio"] = json!(true);
        row["page_url"] = json!(format!("{base}anime/releases/release/{id}"));
    }
    Ok(rows)
}

fn rutor_entries(agent: &ureq::Agent, base: &url::Url, feed: &V, anime: &V) -> Result<Vec<V>> {
    let mut address = base.join("search/0/10/000/0/")?;
    address
        .path_segments_mut()
        .unwrap()
        .pop_if_empty()
        .push(&search_title(anime));
    let content = bytes(agent.get(address.as_str()).call()?)?;
    parse_rutor(base, feed, std::str::from_utf8(&content)?)
}

fn parse_rutor(base: &url::Url, feed: &V, html: &str) -> Result<Vec<V>> {
    let downloads = if base.as_str() == "https://rutor.info/" { "https://d.rutor.info/" } else { base.as_str() };
    static ROW: LazyLock<regex::Regex> =
        LazyLock::new(|| regex::Regex::new(r"(?is)<tr\b[^>]*>.*?</tr>").unwrap());
    static RELEASE: LazyLock<regex::Regex> = LazyLock::new(|| {
        regex::Regex::new(r#"(?i)<a\s+href="(/torrent/(\d+)/[^"]*)">([^<]+)</a>"#).unwrap()
    });
    static VOICE: LazyLock<regex::Regex> = LazyLock::new(|| {
        regex::Regex::new(r"(?i)\|\s*(?:L[12]|D|P[12]|ДБ|МВО|ДВО|ГР)(?:\s*\||\s*$)|\b(?:Akari\s+Group|AEROChannelEkat|RainDeath|KinoRay)\b").unwrap()
    });
    static SEEDS: LazyLock<regex::Regex> = LazyLock::new(|| {
        regex::Regex::new(r#"(?i)<span class="green">(?:<img[^>]*>)?(?:&nbsp;|\s)*(\d+)"#).unwrap()
    });
    static SIZE: LazyLock<regex::Regex> =
        LazyLock::new(|| regex::Regex::new(r"(?i)>([\d.,]+)&nbsp;(TB|GB|MB|KB)</td>").unwrap());
    let lower = html.to_ascii_lowercase();
    ensure!(
        lower.contains("<title>") && lower.contains("rutor"),
        "Неожиданный ответ RuTor"
    );
    let mut rows = vec![];
    for row in ROW
        .find_iter(html)
        .filter_map(|row| {
            RELEASE
                .captures(row.as_str())
                .map(|release| (row.as_str(), release))
        })
        .take(150)
    {
        let (html, release) = row;
        let id = &release[2];
        let title = release[3]
            .trim()
            .replace("&quot;", "\"")
            .replace("&#39;", "'")
            .replace("&amp;", "&");
        let seeds = SEEDS
            .captures(html)
            .and_then(|c| c[1].parse::<i64>().ok())
            .unwrap_or(-1);
        if !matches_feed(&feed["filters"], &title, seeds) {
            continue;
        }
        let size = SIZE.captures(html).map(|c| format!("{} {}", &c[1], &c[2]));
        rows.push(json!({
            "feed_id":feed["id"], "anime_id":feed["anime_id"], "guid":format!("rutor:{id}"),
            "source":"RuTor", "russian_audio":VOICE.is_match(&title), "title":title,
            "seeders":seeds, "size":size,
            "torrent_url":format!("{downloads}download/{id}"),
            "page_url":format!("{}{}", base.origin().ascii_serialization(), &release[1])
        }));
    }
    Ok(rows)
}

const RUTRACKER_FEED: &str = "/api/v2.0/indexers/rutracker/results/torznab";
const RUTRACKER_RU_FEED: &str = "/api/v2.0/indexers/rutracker-ru/results/torznab";

fn rutracker_url(address: &str, key: &str) -> Result<url::Url> {
    let mut address = url::Url::parse(address.trim()).context("Неверный URL Jackett")?;
    let path = address.path().trim_end_matches('/').to_owned();
    ensure!(
        address.scheme() == "http"
            && matches!(
                address.host_str(),
                Some("localhost" | "127.0.0.1" | "[::1]")
            )
            && address.username().is_empty()
            && address.password().is_none()
            && [RUTRACKER_FEED, RUTRACKER_RU_FEED]
                .iter()
                .any(|feed| path == *feed || path.strip_suffix("/api") == Some(*feed)),
        "Укажите локальный адрес Torznab именно для индексатора RuTracker в Jackett"
    );
    let embedded_key = address
        .query_pairs()
        .find(|(k, _)| k == "apikey")
        .map(|(_, v)| v.into_owned());
    let key = if key.trim().is_empty() {
        embedded_key.as_deref().unwrap_or("")
    } else {
        key.trim()
    };
    ensure!(!key.is_empty(), "Введите API Key из Jackett");
    let endpoint = path.strip_suffix("/api").unwrap_or(&path);
    address.set_path(&format!("{endpoint}/api"));
    address.set_query(None);
    address.set_fragment(None);
    address.query_pairs_mut().append_pair("apikey", key);
    Ok(address)
}

fn save_rutracker(body: &V) -> Result<V> {
    let sealed = if body["disconnect"] == true {
        V::Null
    } else {
        let address = rutracker_url(s(&body["url"]), s(&body["key"]))?;
        json!(shiki::protect(address.as_str().as_bytes().to_vec(), true)?)
    };
    update(|d| {
        let configured = !sealed.is_null();
        d["rutracker_jackett"] = sealed;
        d["settings"]["rutracker_configured"] = json!(configured);
        Ok(json!({"configured":configured}))
    })
}

fn rutracker_topic(address: &str) -> Option<String> {
    let address = url::Url::parse(address.trim()).ok()?;
    if !matches!(address.scheme(), "http" | "https")
        || !matches!(
            address.host_str(),
            Some("rutracker.org" | "rutracker.net" | "rutracker.nl" | "rutracker.ru")
        )
    {
        return None;
    }
    topic_page(&address)
}

fn topic_page(address: &url::Url) -> Option<String> {
    if !matches!(address.path(), "/forum/viewtopic.php" | "/viewtopic.php")
    {
        return None;
    }
    let id = address
        .query_pairs()
        .find(|(key, _)| key == "t")?
        .1
        .parse::<u64>()
        .ok()?;
    (id > 0).then(|| format!("{}{}?t={id}", address.origin().ascii_serialization(), address.path()))
}

fn parse_rutracker(feed: &V, xml: &str) -> Result<Vec<V>> {
    let doc = roxmltree::Document::parse(xml).context("Неверный RSS от Jackett")?;
    ensure!(
        doc.root_element().has_tag_name("rss"),
        "Jackett отклонил запрос RuTracker"
    );
    let channel = doc
        .root_element()
        .children()
        .find(|node| node.has_tag_name("channel"))
        .context("Ответ Jackett без RSS-канала")?;
    let mut rows = vec![];
    for node in channel
        .children()
        .filter(|node| node.has_tag_name("item"))
        .take(100)
    {
        let field = |key| {
            node.children()
                .find(|child| child.has_tag_name(key))
                .and_then(|child| child.text())
                .unwrap_or("")
                .trim()
        };
        let attr = |name| {
            node.children()
                .find(|child| {
                    child.tag_name().name() == "attr" && child.attribute("name") == Some(name)
                })
                .and_then(|child| child.attribute("value"))
        };
        let Some(page) = ["comments", "guid", "link"]
            .into_iter()
            .find_map(|key| rutracker_topic(field(key)))
        else {
            continue;
        };
        let title = field("title");
        let seeds = attr("seeders")
            .and_then(|value| value.parse::<i64>().ok())
            .unwrap_or(-1);
        if !matches_feed(&feed["filters"], title, seeds) {
            continue;
        }
        let size = field("size")
            .parse::<u64>()
            .ok()
            .map(|bytes| format!("{:.2} GiB", bytes as f64 / 1_073_741_824.0));
        rows.push(
            json!({"feed_id":feed["id"],"anime_id":feed["anime_id"],"guid":page,
            "source":"RuTracker","title":title,"page_url":page,"size":size,"seeders":seeds}),
        );
    }
    Ok(rows)
}

fn rutracker_entries(feed: &V, anime: &V, sealed: V) -> Result<Vec<V>> {
    let secret = shiki::protect(serde_json::from_value(sealed)?, false)?;
    let mut address = url::Url::parse(std::str::from_utf8(&secret)?)
        .map_err(|_| anyhow::anyhow!("Неверная сохранённая настройка Jackett"))?;
    address
        .query_pairs_mut()
        .append_pair("t", "search")
        .append_pair("q", &search_title(anime));
    let agent = ureq::AgentBuilder::new()
        .try_proxy_from_env(false)
        .redirects(0)
        .timeout(Duration::from_secs(8))
        .build();
    let response = agent.get(address.as_str()).call().map_err(|e| match e {
        ureq::Error::Status(code, _) => anyhow::anyhow!("Jackett вернул HTTP {code}"),
        _ => anyhow::anyhow!("Локальный Jackett недоступен"),
    })?;
    parse_rutracker(feed, std::str::from_utf8(&bytes(response)?)?)
}

// Anonymous public search; never send account credentials or tracker passkeys.
fn rutracker_direct_url(base: &url::Url, anime: &V) -> Result<url::Url> {
    let mut address = base.join("tracker.php")?;
    address.query_pairs_mut()
        .append_pair("f", "1343")
        .append_pair("nm", &search_title(anime))
        .append_pair("allw", "1")
        .append_pair("o", "10")
        .append_pair("s", "2");
    Ok(address)
}

// Accept only a BitTorrent v1 magnet with a valid info hash.
fn validated_magnet(raw: &str) -> Option<String> {
    if raw.len() > 8192 || raw.chars().any(char::is_control) { return None; }
    let u = url::Url::parse(raw).ok()?;
    if u.scheme() != "magnet" || !u.path().is_empty() || u.host_str().is_some() || u.fragment().is_some() { return None; }
    let valid = u.query_pairs().any(|(k, v)| {
        k == "xt" && v.strip_prefix("urn:btih:").is_some_and(|h| {
            (h.len() == 40 && h.bytes().all(|b| b.is_ascii_hexdigit())) ||
            (h.len() == 32 && h.bytes().all(|b| matches!(b.to_ascii_uppercase(), b'A'..=b'Z' | b'2'..=b'7')))
        })
    });
    valid.then(|| u.to_string())
}

fn parse_rutracker_html(base: &url::Url, feed: &V, html: &str) -> Result<Vec<V>> {
    use scraper::{Html, Selector};
    let doc = Html::parse_document(html);
    let sel = |value: &str| Selector::parse(value).unwrap();
    let table = sel("#tor-tbl");
    let row_sel = sel("#tor-tbl tr.hl-tr");
    let title_sel = sel("a.tLink");
    let size_sel = sel("td.nowrap > u");
    let seeds_sel = sel("td.seedmed b");
    let peers_sel = sel("td.leechmed b");
    let date_sel = sel("td[title='Добавлен'] u");
    let magnet_sel = sel("a[href^=\"magnet:\"]");
    let category_sel = sel("a[href='tracker.php?f=1343']");
    ensure!(doc.select(&table).next().is_some(), "RuTracker: таблица результатов отсутствует (пустой поиск или блокировка)");
    let mut rows = vec![];
    for row in doc.select(&row_sel).take(150) {
        if row.select(&category_sel).next().is_none() { continue; }
        let Some(link) = row.select(&title_sel).next() else { continue; };
        let Some(href) = link.value().attr("href") else { continue; };
        let Ok(address) = base.join(href) else { continue; };
        if address.origin() != base.origin() { continue; }
        let Some(page) = topic_page(&address) else { continue; };
        let title = link.text().collect::<String>().split_whitespace().collect::<Vec<_>>().join(" ");
        let number = |selector: &Selector| -> Option<i64> {
            row.select(selector).next()?.text().collect::<String>().trim().parse().ok()
        };
        let seeds = number(&seeds_sel).unwrap_or(-1);
        if !matches_feed(&feed["filters"], &title, seeds) { continue; }
        let size = number(&size_sel).filter(|v| *v >= 0)
            .map(|v| format!("{:.2} GiB", v as f64 / 1_073_741_824.0));
        rows.push(json!({"feed_id":feed["id"],"anime_id":feed["anime_id"],"guid":page,
            "source":"RuTracker","title":title,"page_url":page,"size":size,"seeders":seeds,
            "leechers":number(&peers_sel),"published":number(&date_sel),
            "torrent_url":row.select(&magnet_sel).filter_map(|a| a.value().attr("href")).find_map(validated_magnet)}));
    }
    rows.sort_by_key(|row| std::cmp::Reverse(n(&row["seeders"])));
    Ok(rows)
}

fn rutracker_direct_entries(settings: &V, base: &url::Url, feed: &V, anime: &V) -> Result<Vec<V>> {
    let address = rutracker_direct_url(base, anime)?;
    let agent = torrent_builder(settings)?.redirects(0)
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36")
        .timeout(Duration::from_secs(15)).build();
    let response = agent.get(address.as_str()).call()?;
    ensure!((200..300).contains(&response.status()), "RuTracker: неожиданный HTTP {}", response.status());
    parse_rutracker_html(base, feed, std::str::from_utf8(&bytes(response)?)?)
}

fn entries(feed: &V) -> Result<(Vec<V>, Vec<String>)> {
    let address = url(&feed["url"])?;
    let settings = db()["settings"].clone();
    let agent = torrent_agent(&settings)?;
    if n(&feed["anime_id"]) <= 0
        || !address
            .as_str()
            .starts_with("https://nyaa.si/?page=rss&c=1_0&f=0&q=")
    {
        let source = if address.host_str() == Some("nyaa.si") { "Nyaa" } else { "RSS" };
        return rss_entries(&agent, feed, &address)
            .map(|rows| (rows, vec![]))
            .map_err(|e| anyhow::anyhow!("{}", source_error(source, &e)));
    }
    let anime = item(n(&feed["anime_id"]))?;
    let ani = mirror(s(&settings["mirror_aniliberty"]), ANI)?;
    let tor = mirror(s(&settings["mirror_rutor"]), RUTOR)?;
    let tracker = mirror(s(&settings["mirror_rutracker"]), TRACKER)?;
    let jackett = db()["rutracker_jackett"].clone();
    thread::scope(|scope| {
        let rutor = scope.spawn(|| rutor_entries(&agent, &tor, feed, &anime));
        let aniliberty = scope.spawn(|| aniliberty_entries(&agent, &ani, feed, &anime));
        let rutracker = scope.spawn(|| {
            match rutracker_direct_entries(&settings, &tracker, feed, &anime) {
                Ok(rows) => Ok(rows),
                Err(error) if !jackett.is_null() => rutracker_entries(feed, &anime, jackett)
                    .map_err(|_| error),
                Err(error) => Err(error),
            }
        });
        let nyaa = rss_entries(&agent, feed, &address);
        merge_sources([
            ("AniLiberty", aniliberty.join().unwrap()),
            ("RuTor", rutor.join().unwrap()),
            ("RuTracker", rutracker.join().unwrap()),
            ("Nyaa", nyaa),
        ])
    })
}

fn merge_sources<const N: usize>(sources: [(&str, Result<Vec<V>>); N]) -> Result<(Vec<V>, Vec<String>)> {
    let mut rows = vec![];
    let mut warnings = vec![];
    for (source, result) in sources {
        match result {
            Ok(mut found) => rows.append(&mut found),
            Err(error) => warnings.push(source_error(source, &error)),
        }
    }
    ensure!(warnings.len() < N, "{}\n{HINT}", warnings.join("\n"));
    Ok((rows, warnings))
}
fn fetch(id: i64) -> Result<V> {
    let feed = {
        let d = db();
        d["feeds"][find(&d["feeds"], "id", id).context("Нет ленты")?].clone()
    };
    let result = entries(&feed);
    let failed = result.is_err();
    let error = match &result {
        Err(error) => Some(error.to_string()),
        Ok((_, warnings)) if !warnings.is_empty() => Some(warnings.join("\n")),
        _ => None,
    };
    let stats = update(|d| {
        let i = find(&d["feeds"], "id", id).context("Нет ленты")?;
        let f = &mut d["feeds"][i];
        ensure!(f["url"] == feed["url"]);
        f["last_fetch"] = json!(now());
        f["last_error"] = json!(error);
        let russian_only = f["filters"]["russian_audio"] == true;
        let mut fresh = 0;
        let mut total = 0;
        let list = &mut d["releases"];
        let mut key = next(list);
        let mut warnings = vec![];
        if let Ok((rows, source_warnings)) = result {
            warnings = source_warnings;
            for mut row in rows.into_iter().rev() {
                let visible = matches_audio(&row, russian_only);
                total += usize::from(visible);
                if let Some(index) = arr(list).iter().position(|x| x["feed_id"] == id && x["guid"] == row["guid"]) {
                    for field in ["seeders", "leechers", "size", "russian_audio", "torrent_url", "page_url"] {
                        if !row[field].is_null() { list[index][field] = row[field].clone(); }
                    }
                    continue;
                }
                row["id"] = json!(key);
                key += 1;
                list.as_array_mut().unwrap().insert(0, row);
                fresh += usize::from(visible);
            }
            list.as_array_mut().unwrap().truncate(3000)
        }
        Ok(json!({"entries":total,"new":fresh,"warnings":warnings}))
    })?;
    if failed {
        bail!("{}", error.unwrap_or_default())
    }
    Ok(stats)
}
fn all() -> V {
    let ids: Vec<_> = arr(&db()["feeds"])
        .iter()
        .filter(|f| f["enabled"] == true)
        .map(|f| n(&f["id"]))
        .collect();
    let mut results = vec![];
    let mut errors = vec![];
    for id in ids {
        match fetch(id) {
            Ok(v) => results.push(v),
            Err(e) => errors.push(e.to_string()),
        }
    }
    json!({"results":results,"errors":errors})
}
pub fn monitor() {
    let mut last = Instant::now();
    loop {
        thread::sleep(Duration::from_secs(30));
        let min = n(&db()["settings"]["torrent_refresh_minutes"]).clamp(5, 720);
        if last.elapsed().as_secs() >= min as u64 * 60 {
            all();
            last = Instant::now()
        }
    }
}
fn local(dir: &Path, depth: u8, files: &mut Vec<String>) {
    if depth > 8 || files.len() > 20000 {
        return;
    }
    if let Ok(entries) = fs::read_dir(dir) {
        for e in entries.flatten() {
            let p = e.path();
            if p.is_symlink() {
                continue;
            }
            if p.is_dir() {
                local(&p, depth + 1, files)
            } else if ["mp4", "mkv", "avi", "webm"]
                .contains(&p.extension().and_then(|x| x.to_str()).unwrap_or(""))
            {
                files.push(e.file_name().to_string_lossy().to_lowercase())
            }
        }
    }
}
fn releases(q: &Query) -> V {
    let d = db();
    let folders = d["settings"]["watch_folders"].clone();
    let only_russian = q.get("russian_audio").is_some_and(|v| v == "true");
    let feed_id = q.get("feed_id").and_then(|v| v.parse::<i64>().ok());
    let russian_feeds: std::collections::HashSet<_> = arr(&d["feeds"])
        .iter()
        .filter(|f| f["filters"]["russian_audio"] == true)
        .map(|f| n(&f["id"]))
        .collect();
    let mut list: Vec<_> = arr(&d["releases"])
        .iter()
        .filter(|x| q.get("only_matched").is_none_or(|v| v != "true") || n(&x["anime_id"]) > 0)
        .filter(|x| feed_id.is_none_or(|id| n(&x["feed_id"]) == id))
        .filter(|x| matches_audio(x, only_russian || russian_feeds.contains(&n(&x["feed_id"]))))
        .cloned()
        .collect();
    list.sort_by_key(|x| std::cmp::Reverse(x["seeders"].as_i64().unwrap_or(-1)));
    list.truncate(150);
    for x in &mut list {
        if let Some(i) = find(&d["items"], "id", n(&x["anime_id"])) {
            x["anime_title"] = d["items"][i]["title"].clone();
            x["alt"] = d["items"][i]["title_english"].clone()
        }
    }
    drop(d);
    let mut files = vec![];
    for p in arr(&folders) {
        local(Path::new(s(p)), 0, &mut files)
    }
    let parsed: Vec<_> = files.iter().map(|v| detector::parse(v)).collect();
    for x in &mut list {
        x["has_local"] = json!(parsed.iter().any(|p| {
            p["episode"] == x["episode"]
                && ["anime_title", "alt"]
                    .iter()
                    .any(|k| !s(&x[*k]).is_empty() && s(&x[*k]).to_lowercase() == s(&p["title"]))
        }))
    }
    json!({"items":list})
}
fn download(id: i64) -> Result<V> {
    let d = db();
    let i = find(&d["releases"], "id", id).context("Релиз не найден")?;
    let release = d["releases"][i].clone();
    let settings = d["settings"].clone();
    drop(d);
    let result = download_release(&release, &settings, launch_torrent)?;
    if result["magnet"] == true {
        return Ok(result);
    }
    update(|d| {
        if let Some(i) = find(&d["releases"], "id", id) {
            d["releases"][i]["downloaded"] = json!(true);
        }
        Ok(result)
    })
}

fn launch_torrent(source: &str, save_path: Option<&Path>) -> Result<()> {
    match save_path {
        Some(path) => torrent_download::add_to_qbittorrent(source, path),
        None => open(source).map(|_| ()),
    }
}

fn download_release(
    release: &V,
    settings: &V,
    launch: impl FnOnce(&str, Option<&Path>) -> Result<()>,
) -> Result<V> {
    let raw = s(&release["torrent_url"]);
    if raw.starts_with("magnet:") {
        ensure!(release["source"] == "RuTracker", "Неподдерживаемый источник magnet");
        let magnet = validated_magnet(raw).context("Некорректная magnet-ссылка")?;
        let path = torrent_download::configured(settings);
        if path.is_some() {
            // qBittorrent uses a literal pipe to separate arguments sent to a running instance.
            launch(&magnet.replace('|', "%7C"), path)?;
        } else {
            launch(&magnet, path).context(
                "Не удалось запустить торрент-клиент. Проверьте ассоциацию magnet в Windows",
            )?;
        }
        return Ok(json!({"magnet":true,"opened":true}));
    }
    let u = url(&release["torrent_url"])?;
    let agent = torrent_agent(settings)?;
    let response = agent.get(u.as_str()).call()
        .map_err(|e| anyhow::anyhow!("{}", source_error("Загрузка", &e.into())))?;
    let final_url = url::Url::parse(response.get_url())?;
    let buf = bytes(response).map_err(|e| anyhow::anyhow!("{}", source_error("Загрузка", &e)))?;
    save_torrent(n(&release["id"]), &buf, &u, &final_url, settings, launch)
}

fn save_torrent(
    id: i64,
    buf: &[u8],
    initial_url: &url::Url,
    final_url: &url::Url,
    settings: &V,
    launch: impl FnOnce(&str, Option<&Path>) -> Result<()>,
) -> Result<V> {
    let torrent: serde_bencode::value::Value =
        serde_bencode::from_bytes(buf).context("Получен некорректный торрент")?;
    use serde_bencode::value::Value::Dict;
    ensure!(
        matches!(torrent,Dict(ref m) if matches!(m.get(&b"info"[..]),Some(Dict(info)) if info.contains_key(&b"name"[..])&&info.contains_key(&b"piece length"[..]))&&(m.contains_key(&b"announce"[..])||m.contains_key(&b"announce-list"[..]))),
        "Неверный формат torrent"
    );
    let dir = Path::new(s(&settings["torrent_dir"]));
    fs::create_dir_all(dir)?;
    let path = dir.join(format!("Taiga-{id}-{}.torrent", now()));
    fs::File::create_new(&path)?.write_all(buf)?;
    let trusted = |x: &url::Url| {
        x.scheme() == "https"
            && matches!(
                x.host_str(),
                Some("nyaa.si" | "anidex.info" | "subsplease.org")
            )
    };
    let mut result = json!({"path":path,"opened":false});
    if settings["torrent_auto_open"] == true && trusted(initial_url) && trusted(final_url) {
        let save_path = torrent_download::configured(settings);
        match launch(path.to_str().context("Некорректный путь к .torrent")?, save_path) {
            Ok(()) => result["opened"] = json!(true),
            Err(error) if save_path.is_some() => result["open_error"] = json!(error.to_string()),
            Err(_) => {}
        }
    }
    Ok(result)
}
fn save(id: Option<i64>, b: V) -> Result<V> {
    url(&b["url"])?;
    update(|d| {
        let list = &mut d["feeds"];
        let key = id.unwrap_or_else(|| next(list));
        let mut f = if id.is_some() {
            list[find(list, "id", key).context("Лента не найдена")?].clone()
        } else {
            json!({"id":key,"enabled":true})
        };
        merge(&mut f, &b);
        f["id"] = json!(key);
        if let Some(i) = find(list, "id", key) {
            list[i] = f
        } else {
            list.as_array_mut().unwrap().push(f)
        }
        Ok(json!({"id":key}))
    })
}
pub fn route(method: &str, path: &[&str], q: &Query, b: V) -> Result<V> {
    match (method, path) {
        ("PUT", ["rutracker"]) => save_rutracker(&b),
        ("GET", ["feeds"]) => Ok(json!({"items":db()["feeds"]})),
        ("POST", ["feeds"]) => save(None, b),
        ("PUT", ["feeds", id]) => save(Some(id.parse()?), b),
        ("DELETE", ["feeds", id]) => {
            let id: i64 = id.parse()?;
            update(|d| {
                for (k, field) in [("feeds", "id"), ("releases", "feed_id")] {
                    d[k].as_array_mut().unwrap().retain(|x| x[field] != id)
                }
                Ok(json!({}))
            })
        }
        ("POST", ["feeds", "fetch-all"]) => Ok(all()),
        ("POST", ["feeds", id, "fetch"]) => Ok(json!({"result":fetch(id.parse()?)?})),
        ("GET", ["releases"]) => Ok(releases(q)),
        ("POST", ["releases", id, "download"]) => download(id.parse()?),
        ("POST", ["library", id, "torrents"]) => {
            let a = item(id.parse()?)?;
            let u = nyaa_anime_feed(if s(&a["title_english"]).is_empty() {
                s(&a["title"])
            } else {
                s(&a["title_english"])
            });
            let f = save(
                None,
                json!({"name":a["title"],"anime_id":a["id"],"url":u.as_str(),
                    "filters":{"russian_audio": b["russian_audio"] != false}}),
            )?;
            Ok(json!({"feed_id":f["id"],"result":fetch(n(&f["id"]))?}))
        }
        _ => bail!("Неизвестная команда"),
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn magnet_download_uses_configured_qbittorrent_folder_and_keeps_legacy_handoff() -> Result<()> {
        let magnet = "magnet:?xt=urn:btih:0123456789012345678901234567890123456789&dn=Episode|Title";
        let release = json!({"torrent_url":magnet,"source":"RuTracker"});
        let path = Path::new(r"D:\Аниме и сериалы");
        let settings = json!({torrent_download::KEY:path});
        assert_eq!(
            download_release(&release, &settings, |source, save_path| {
                assert_eq!(source, magnet.replace('|', "%7C"));
                assert_eq!(save_path, Some(path));
                Ok(())
            })?,
            json!({"magnet":true,"opened":true})
        );
        download_release(&release, &json!({}), |source, save_path| {
            assert_eq!(source, magnet);
            assert_eq!(save_path, None);
            Ok(())
        })?;
        let rejected = download_release(
            &json!({"torrent_url":magnet,"source":"Nyaa"}),
            &settings,
            |_, _| panic!("Unexpected launch"),
        );
        assert!(rejected.is_err());
        Ok(())
    }

    #[test]
    fn torrent_file_download_saves_metadata_and_uses_content_path_only_for_trusted_auto_open() -> Result<()> {
        let dir = DIR.join("torrent-file-fixture");
        let content = dir.join("Аниме и сериалы");
        let trusted = url::Url::parse("https://nyaa.si/download/1.torrent")?;
        let untrusted = url::Url::parse("https://example.test/download/1.torrent")?;
        let torrent = b"d8:announce14:http://tracker4:infod4:name7:episode12:piece lengthi16384eee";
        let mut settings = json!({"torrent_dir":dir,torrent_download::KEY:content,"torrent_auto_open":true});

        let result = save_torrent(1, torrent, &trusted, &trusted, &settings, |source, save_path| {
            assert_eq!(save_path, Some(content.as_path()));
            let source = Path::new(source);
            assert_eq!(source.parent(), Some(dir.as_path()));
            assert_eq!(fs::read(source)?, torrent);
            Ok(())
        })?;
        assert_eq!(result["opened"], true);

        let result = save_torrent(2, torrent, &trusted, &trusted, &settings, |_, _| {
            bail!("qBittorrent unavailable")
        })?;
        assert_eq!(result["opened"], false);
        assert_eq!(result["open_error"], "qBittorrent unavailable");
        assert!(Path::new(s(&result["path"])).is_file());

        for (id, initial, final_url, auto_open) in [
            (3, &trusted, &untrusted, true),
            (4, &untrusted, &trusted, true),
            (5, &trusted, &trusted, false),
        ] {
            settings["torrent_auto_open"] = json!(auto_open);
            let result = save_torrent(id, torrent, initial, final_url, &settings, |_, _| {
                panic!("Unexpected automatic launch")
            })?;
            assert_eq!(result["opened"], false);
        }

        settings["torrent_auto_open"] = json!(true);
        settings[torrent_download::KEY] = V::Null;
        save_torrent(6, torrent, &trusted, &trusted, &settings, |_, path| {
            assert_eq!(path, None);
            Ok(())
        })?;
        for entry in fs::read_dir(&dir)? {
            fs::remove_file(entry?.path())?;
        }
        fs::remove_dir(dir)?;
        Ok(())
    }

    use super::*;

    #[test]
    fn search_errors_hide_urls_and_explain_timeouts() -> Result<()> {
        let timeout = || anyhow::anyhow!("https://example.org/?q=%D0%93%D1%83: native_tls (os error 10060)");
        let failed = ["AniLiberty", "RuTor", "RuTracker", "Nyaa"].map(|name| (name, Err(timeout())));
        let message = merge_sources(failed).unwrap_err().to_string();
        assert!(message.ends_with(HINT));
        assert_eq!(message.matches("нет ответа от сервера").count(), 4);
        for raw in ["%D0%", "https:", "native_tls", "10060"] {
            assert!(!message.contains(raw));
        }
        let (rows, warnings) = merge_sources([
            ("Nyaa", Ok(vec![json!(1)])),
            ("RuTor", Err(anyhow::anyhow!("native_tls: https://example.org/%D0%93"))),
        ])?;
        assert_eq!(rows, [json!(1)]);
        assert_eq!(warnings, ["RuTor: не удалось установить защищённое соединение"]);
        Ok(())
    }

    #[test]
    fn torrent_proxy_accepts_only_http_origins() -> Result<()> {
        assert!(proxy(" ").is_ok_and(|p| p.is_none()));
        assert!(proxy(" http://127.0.0.1:2080/ ")?.is_some());
        for raw in ["socks5://host:80", "https://host", "http://host:0", "http://host:99999",
                    "http://user:secret@host", "http://host/path", "not a proxy"] {
            let error = validate_network_setting("torrent_proxy", &json!(raw)).unwrap_err();
            assert!(error.to_string().contains("Прокси"));
            assert!(!error.to_string().contains("secret"));
        }
        Ok(())
    }

    #[test]
    fn proxy_receives_tracker_connection() -> Result<()> {
        let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let settings = json!({"torrent_proxy":format!("http://{}", server.server_addr())});
        let agent = torrent_agent(&settings)?;
        let worker = thread::spawn(move || {
            let req = server.recv_timeout(Duration::from_secs(5)).unwrap().unwrap();
            let target = req.url().to_owned();
            req.respond(tiny_http::Response::empty(403)).unwrap();
            target
        });
        let result = agent.get("https://tracker.invalid/search").timeout(Duration::from_secs(5)).call();
        assert!(result.is_err());
        assert_eq!(worker.join().unwrap(), "tracker.invalid:443");
        Ok(())
    }

    #[test]
    fn aniliberty_mirror_handles_api_rss_and_download_links() -> Result<()> {
        let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let base = mirror(&format!("http://{}", server.server_addr()), ANI)?;
        let worker = thread::spawn(move || {
            for (path, body) in [
                ("/api/v1/app/search/releases?query=Test", r#"[{"id":42,"name":{"main":"Test"}}]"#),
                ("/api/v1/anime/torrents/rss/release/42", r#"<rss><channel><item><title>Test</title><enclosure url="https://anilibria.top/file.torrent"/></item></channel></rss>"#),
            ] {
                let req = server.recv_timeout(Duration::from_secs(5)).unwrap().unwrap();
                assert_eq!(req.url(), path);
                req.respond(tiny_http::Response::from_string(body)).unwrap();
            }
        });
        let rows = aniliberty_entries(&HTTP, &base, &json!({"anime_id":1}), &json!({"title":"Test"}))?;
        worker.join().unwrap();
        assert_eq!(rows[0]["torrent_url"], format!("{base}file.torrent"));
        assert_eq!(rows[0]["page_url"], format!("{base}anime/releases/release/42"));
        Ok(())
    }

    #[test]
    fn tracker_mirrors_preserve_origin_and_defaults() -> Result<()> {
        for raw in ["file:///tmp", "https://user@host", "https://host/?q=x", "https://host/#x", "//host"] {
            assert!(mirror(raw, ANI).is_err());
        }
        let base = mirror(" https://mirror.example:8443/ ", TRACKER)?;
        let search = rutracker_direct_url(&base, &json!({"title":"Тест"}))?;
        assert_eq!(search.origin(), base.origin());
        assert_eq!(search.path(), "/tracker.php");
        assert!(rutracker_topic("https://mirror.example/viewtopic.php?t=1").is_none());
        let html = r#"<title>RuTor</title><tr><td><a href="/torrent/42/test">Test</a></td></tr>"#;
        let feed = json!({"filters":{}});
        let rows = parse_rutor(&base, &feed, html)?;
        assert_eq!(rows[0]["torrent_url"], "https://mirror.example:8443/download/42");
        assert_eq!(rows[0]["page_url"], "https://mirror.example:8443/torrent/42/test");
        let rows = parse_rutor(&mirror("", RUTOR)?, &feed, html)?;
        assert_eq!(rows[0]["torrent_url"], "https://d.rutor.info/download/42");
        Ok(())
    }

    #[test]
    fn validates_magnet_and_extracts_from_html() -> Result<()> {
        let magnet = "magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&tr=http%3A%2F%2Fexample.org%2Fannounce";
        assert!(validated_magnet(magnet).is_some());
        assert!(validated_magnet("magnet:?xt=urn:btih:bad").is_none());
        assert!(validated_magnet("https://example.org").is_none());
        let html = format!(r#"<table id="tor-tbl"><tr class="hl-tr"><td><a href="tracker.php?f=1343">Anime</a></td><td><a class="tLink" href="viewtopic.php?t=123">Anime [RUS]</a><a href="{}">Magnet</a></td></tr></table>"#, magnet.replace('&', "&amp;"));
        let rows = parse_rutracker_html(&url::Url::parse(TRACKER)?, &json!({"id":1,"anime_id":2}), &html)?;
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0]["torrent_url"], magnet);
        let base = mirror("https://mirror.example", TRACKER)?;
        let rows = parse_rutracker_html(&base, &json!({}), &html)?;
        assert_eq!(rows[0]["page_url"], "https://mirror.example/viewtopic.php?t=123");
        let foreign = html.replace("viewtopic.php", "https://other.example/viewtopic.php");
        assert!(parse_rutracker_html(&base, &json!({}), &foreign)?.is_empty());
        Ok(())
    }

    #[test]
    fn rutracker_queries_local_jackett_and_keeps_topic_links() -> Result<()> {
        let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let endpoint = rutracker_url(
            &format!("http://{}{RUTRACKER_RU_FEED}/", server.server_addr()),
            "fixture",
        )?;
        assert!(rutracker_url("http://example.org/api", "fixture").is_err());
        let worker = thread::spawn(move || {
            let request = server
                .recv_timeout(Duration::from_secs(5))
                .unwrap()
                .unwrap();
            assert!(request.url().contains("t=search"));
            assert!(request.url().contains("apikey=fixture"));
            assert!(request.url().contains("q=Anime"));
            request
                .respond(tiny_http::Response::from_string(
                    r#"
                <rss xmlns:torznab="http://torznab.com/schemas/2015/feed"><channel><item>
                  <title>Anime [RUS]</title>
                  <comments>http://rutracker.ru/forum/viewtopic.php?t=123</comments>
                  <link>http://127.0.0.1/dl?apikey=fixture</link>
                  <size>1073741824</size>
                  <torznab:attr name="seeders" value="9"/>
                </item></channel></rss>
            "#,
                ))
                .unwrap();
        });
        let rows = rutracker_entries(
            &json!({"id":1,"anime_id":2}),
            &json!({"title":"Anime"}),
            json!(shiki::protect(endpoint.as_str().as_bytes().to_vec(), true)?),
        )?;
        worker.join().unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0]["source"], "RuTracker");
        assert_eq!(rows[0]["seeders"], 9);
        assert!(matches_audio(&rows[0], true));
        assert!(!rows[0].to_string().contains("fixture"));
        Ok(())
    }

    #[test]
    #[ignore = "requires live tracker access"]
    fn russian_trackers_return_dubbed_releases() -> Result<()> {
        let feed = json!({"id":1,"anime_id":1,"filters":{"russian_audio":true}});
        for anime in [
            json!({"title":"Сладкий лимонад","service_id":58271}),
            json!({"title":"Наруто: Ураганные хроники","service_id":1735}),
        ] {
            for rows in [
                rutor_entries(&HTTP, &url::Url::parse(RUTOR)?, &feed, &anime)?,
                aniliberty_entries(&HTTP, &url::Url::parse(ANI)?, &feed, &anime)?,
            ] {
                assert!(rows.iter().any(|row| matches_audio(row, true)), "{anime}");
            }
        }
        Ok(())
    }

    #[test]
    fn widens_only_legacy_library_queries() {
        let legacy = "https://nyaa.si/?page=rss&c=1_2&f=0&q=Title+%26+More";
        let mut feeds = [
            json!({"anime_id":7,"url":legacy,"filters":{"russian_audio":true}}),
            json!({"url":legacy}),
            json!({"anime_id":7,"url":format!("{legacy}&u=user")}),
        ];
        let expected = nyaa_anime_feed("Title & More");
        upgrade_library_feeds(&mut feeds);
        assert_eq!(feeds[0]["url"], expected.as_str());
        assert_eq!(feeds[0]["filters"]["russian_audio"], true);
        assert_eq!(feeds[1]["url"], legacy);
        assert_eq!(feeds[2]["url"], format!("{legacy}&u=user"));
    }

    #[test]
    fn russian_audio_requires_an_audio_or_language_marker() {
        for title in [
            "Anime — 01 [RUS]",
            "Anime [RUS(int),JAP +SUB]",
            "Anime [RUS(int)]",
            "Anime — 01 [JPN + Rus]",
            "Anime — 01 (Русская озвучка)",
            "Anime — 01 [Audio: Russian]",
            "Anime — 01 [AniLibria]",
            "Anime — 01 [AniLiberty]",
            "Anime — 01 [Студийная Банда]",
            "Anime — 01 [SHIZA-Project]",
        ] {
            assert!(has_russian_audio(title), "{title}");
        }
        for title in [
            "Anime — 01 [ENG Dub]",
            "Anime — 01 [Russian Subs]",
            "Anime — 01 [RUS SUB]",
            "Anime — 01 [Русские субтитры]",
            "Anime — 01 [Dual Audio]",
            "The Russian Girl — 01",
        ] {
            assert!(!has_russian_audio(title), "{title}");
        }
    }
}
