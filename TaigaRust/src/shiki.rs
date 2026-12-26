use super::*;
const BASE: &str = "https://shikimori.io";
#[cfg(test)]
static MOCK: std::sync::OnceLock<String> = std::sync::OnceLock::new();
static ACCOUNT: Mutex<()> = Mutex::new(());
static LAST: Mutex<Option<Instant>> = Mutex::new(None);
fn request(method: &str, path: &str, token: &str, body: &V) -> Result<V> {
    let mut last = LAST.lock().unwrap();
    for attempt in 0..3 {
        if let Some(t) = *last {
            thread::sleep(Duration::from_millis(750).saturating_sub(t.elapsed()))
        }
        *last = Some(Instant::now());
        #[cfg(test)]
        let endpoint = MOCK.get().expect("local test server");
        #[cfg(not(test))]
        let endpoint = BASE;
        let mut req = HTTP
            .request(method, &format!("{endpoint}{path}"))
            .set("Accept", "application/json");
        if !token.is_empty() {
            req = req.set("Authorization", &format!("Bearer {token}"))
        }
        let r = if method == "GET" {
            req.call()
        } else {
            req.send_json(body)
        };
        match r {
            Ok(v) => {
                ensure!(v.status() < 300, "Shikimori HTTP {}", v.status());
                return Ok(v.into_json()?);
            }
            Err(ureq::Error::Status(code, _))
                if attempt < 2
                    && (code == 429
                        || code >= 500 && (method == "GET" || path == "/api/graphql")) =>
            {
                thread::sleep(Duration::from_secs(2 << attempt))
            }
            Err(ureq::Error::Status(code, _)) => bail!(
                "Shikimori HTTP {code} — {}",
                match code {
                    401 => "Войдите заново",
                    403 => "Нет прав доступа",
                    404 => "Не найдено",
                    429 => "Повторите позже",
                    _ => "Проверьте параметры запроса",
                }
            ),
            Err(e) => bail!("Shikimori — {e}"),
        }
    }
    unreachable!()
}
fn get(path: &str) -> Result<V> {
    request("GET", path, "", &V::Null)
}
fn media(v: &V) -> Result<V> {
    let id = n(&v["id"]);
    ensure!(
        id > 0 && !s(&v["name"]).is_empty(),
        "Некорректный ответ Shikimori"
    );
    let title = if s(&v["russian"]).is_empty() {
        s(&v["name"])
    } else {
        s(&v["russian"])
    };
    let img = s(&v["image"]["original"]);
    let cover = if img.starts_with('/') {
        format!("{BASE}{img}")
    } else {
        img.to_owned()
    };
    let date = s(&v["aired_on"]);
    let season = match date.get(5..7) {
        Some("01" | "02" | "03") => "WINTER",
        Some("04" | "05" | "06") => "SPRING",
        Some("07" | "08" | "09") => "SUMMER",
        Some(_) => "FALL",
        _ => "",
    };
    let mut a = json!({"service_id":id,"title":title,"title_english":v["name"],"cover":cover,"total_episodes":n(&v["episodes"]),"aired_on":date,"season_year":date.get(..4),"season":season,"format":s(&v["kind"]).to_uppercase(),"airing_status":v["status"],"average_score":v["score"]});
    if v.get("genres").is_some() {
        // REST uses the older genre taxonomy. Do not overwrite the library's GraphQL genres.
        let synonyms: Vec<_> = arr(&v["synonyms"])
            .iter()
            .chain(arr(&v["english"]))
            .filter(|x| x.is_string())
            .collect();
        merge(
            &mut a,
            &json!({"description":v["description"],"duration":n(&v["duration"]),"title_native":v["japanese"][0],"synonyms":synonyms}),
        )
    }
    Ok(a)
}
pub fn details(id: i64) -> Result<V> {
    ensure!(id > 0);
    let mut a = media(&get(&format!("/api/animes/{id}"))?)?;
    if let Ok(mut fetched) = genres_batch(&[id])
        && let Some(genres) = fetched.remove(&id)
    {
        a["genres"] = genres;
    }
    for (path, key) in [("related", "relations"), ("similar", "recommendations")] {
        if let Ok(v) = get(&format!("/api/animes/{id}/{path}")) {
            let values:Vec<_>=arr(&v).iter().filter_map(|r|{let x=media(r.get("anime").unwrap_or(r)).ok()?;Some(json!({"title":x["title"],"id":x["service_id"],"cover":x["cover"],"relation":r["relation_russian"]}))}).collect();
            a[key] = json!(values)
        }
    }
    Ok(a)
}
pub fn genres_batch(ids: &[i64]) -> Result<HashMap<i64, V>> {
    parse_genres(&fetch_genres(ids)?)
}

fn fetch_genres(ids: &[i64]) -> Result<V> {
    fetch_catalog_fields(ids, "genres { russian name }")
}

fn fetch_catalog_fields(ids: &[i64], fields: &str) -> Result<V> {
    ensure!((1..=50).contains(&ids.len()));
    let list = ids.iter().map(i64::to_string).collect::<Vec<_>>().join(",");
    let body = json!({
        "query": format!("query Genres($ids: String!) {{ animes(ids: $ids, limit: 50, censored: false) {{ id {fields} }} }}"),
        "variables": {"ids":list}
    });
    request("POST", "/api/graphql", "", &body)
}

fn parse_genres(value: &V) -> Result<HashMap<i64, V>> {
    parse_genre_labels(value, false)
}

fn parse_genre_labels(value: &V, aliases: bool) -> Result<HashMap<i64, V>> {
    ensure!(
        arr(&value["errors"]).is_empty(),
        "Shikimori: ошибка запроса жанров"
    );
    let rows = value["data"]["animes"]
        .as_array()
        .context("Shikimori не вернул список аниме")?;
    let mut result = HashMap::new();
    for row in rows {
        let id = row["id"]
            .as_i64()
            .or_else(|| s(&row["id"]).parse().ok())
            .context("Shikimori: неверный ID")?;
        let labels = row["genres"]
            .as_array()
            .context("Shikimori не вернул поле genres")?;
        let names: Vec<_> = labels
            .iter()
            .flat_map(|g| {
                [s(&g["russian"]), s(&g["name"])]
                    .into_iter()
                    .map(str::trim)
                    .filter(|v| !v.is_empty())
                    .take(if aliases { 2 } else { 1 })
            })
            .collect();
        if !names.is_empty() {
            result.insert(id, json!(names));
        }
    }
    Ok(result)
}
pub fn linked(mut a: V) -> V {
    let d = db();
    if let Some(i) = find(&d["items"], "service_id", n(&a["service_id"])) {
        let x = &d["items"][i];
        merge(
            &mut a,
            &json!({"in_library":true,"local_id":x["id"],"local_status":x["list_status"],"local_progress":x["progress"],"local_total":x["total_episodes"]}),
        )
    }
    a
}
pub fn genre_catalog() -> Result<V> {
    static CATALOG: Mutex<Option<V>> = Mutex::new(None);
    let mut cache = CATALOG.lock().unwrap();
    if let Some(rows) = cache.as_ref() {
        return Ok(rows.clone());
    }
    let genres = get("/api/genres")?;
    let rows: Vec<_> = arr(&genres)
        .iter()
        .filter(|g| g["kind"] != "manga" && n(&g["id"]) > 0)
        .collect();
    ensure!(!rows.is_empty(), "Жанры недоступны");
    let rows = json!(rows);
    *cache = Some(rows.clone());
    Ok(rows)
}

// REST combines IDs with AND. Never narrow a union to just one of its genres.
fn genre_ids(filter: &GenreFilter, catalog: &V) -> Option<String> {
    if filter.selected.is_empty() || (filter.any && filter.selected.len() > 1) {
        return None;
    }
    let mut ids = std::collections::BTreeSet::new();
    for name in &filter.selected {
        let genre = arr(catalog).iter().find(|g| {
            ["russian", "name"]
                .iter()
                .any(|key| s(&g[*key]).trim().to_lowercase() == *name)
        })?;
        ids.insert(n(&genre["id"]));
    }
    Some(ids.iter().map(i64::to_string).collect::<Vec<_>>().join(","))
}

fn search_url(op: &str, q: &Query, ids: Option<&str>) -> Result<url::Url> {
    let val = |k: &str| q.get(k).map(String::as_str).unwrap_or("");
    let mut url = url::Url::parse(&format!("{BASE}/api/animes"))?;
    let order = match val("order") {
        "score" => "ranked",
        "name" => "name",
        "episodes" => "episodes",
        "aired_on" => "aired_on",
        _ => "popularity",
    };
    let kinds = val("kind");
    if !kinds.is_empty() {
        ensure!(kinds.split(',').all(|k| matches!(
            k,
            "tv" | "tv_special" | "movie" | "ova" | "ona" | "special" | "music"
        )));
        url.query_pairs_mut().append_pair("kind", kinds);
    }
    // REST accepts integer thresholds 1–9. The WebView applies the exact bounds.
    if !val("score").is_empty() {
        let score = val("score").parse::<f64>()?;
        ensure!((0.0..=10.0).contains(&score));
        if score >= 1.0 {
            url.query_pairs_mut()
                .append_pair("score", &score.floor().min(9.0).to_string());
        }
    }
    url.query_pairs_mut()
        .append_pair("order", order)
        .append_pair("limit", "30")
        .append_pair("page", val("page"));
    if op == "search" && !val("q").is_empty() {
        url.query_pairs_mut().append_pair("search", val("q"));
    } else if op == "season" && val("season") == "ALL" {
        url.query_pairs_mut().append_pair("season", val("year"));
    } else if op == "season" {
        url.query_pairs_mut().append_pair(
            "season",
            &format!("{}_{}", val("season").to_lowercase(), val("year")),
        );
    }
    if let Some(ids) = ids {
        url.query_pairs_mut().append_pair("genre", ids);
    }
    Ok(url)
}

fn filter_discover(items: &mut Vec<V>, filter: &GenreFilter, response: &V) -> Result<()> {
    let labels = parse_genre_labels(response, true)?;
    items.retain(|a| {
        let genres = labels.get(&n(&a["service_id"])).unwrap_or(&V::Null);
        filter.matches(arr(genres).iter().map(|name| s(name).to_lowercase()))
    });
    Ok(())
}

fn attach_popularity(items: &mut [V], response: &V) {
    for row in arr(&response["data"]["animes"]) {
        let id = s(&row["id"]).parse().unwrap_or_else(|_| n(&row["id"]));
        let counts = arr(&row["statusesStats"]);
        if !counts.is_empty()
            && let Some(item) = items.iter_mut().find(|a| n(&a["service_id"]) == id)
        {
            item["members"] = json!(counts.iter().map(|x| n(&x["count"])).sum::<i64>());
        }
    }
}

pub fn search(op: &str, q: Query) -> Result<V> {
    let filter = GenreFilter::parse(&q)?;
    let ids = if filter.selected.is_empty() || (filter.any && filter.selected.len() > 1) {
        None
    } else {
        genre_ids(&filter, &genre_catalog().unwrap_or_default())
    };
    let url = search_url(op, &q, ids.as_deref())?;
    let v = get(&url[url::Position::BeforePath..])?;
    let rows = v.as_array().context("Нет списка")?;
    let mut items: Vec<_> = rows.iter().filter_map(|x| media(x).ok()).collect();
    // Library may contain GraphQL-only genres missing from the older REST catalog.
    let labels = ids.is_none() && !filter.selected.is_empty();
    // Text search can override REST order with relevance. Count real list entries
    // for popularity across loaded matches, sharing the genre batch when needed.
    let members = op == "search"
        && q.get("q").is_some_and(|v| !v.is_empty())
        && q.get("order").is_some_and(|v| v == "popularity");
    if (labels || members) && !items.is_empty() {
        let batch: Vec<_> = items.iter().map(|a| n(&a["service_id"])).collect();
        let fields = match (labels, members) {
            (true, true) => "genres { russian name } statusesStats { count }",
            (true, false) => "genres { russian name }",
            _ => "statusesStats { count }",
        };
        match fetch_catalog_fields(&batch, fields) {
            Ok(data) => {
                if labels {
                    filter_discover(&mut items, &filter, &data)?;
                }
                if members {
                    attach_popularity(&mut items, &data);
                }
            }
            Err(e) if labels => return Err(e),
            Err(_) => {} // Optional counts unavailable. Preserve REST order.
        }
    }
    let items: Vec<_> = items.into_iter().map(linked).collect();
    Ok(json!({"items":items,"has_next":rows.len()==30}))
}
// Windows DPAPI binds the encrypted session to the current Windows user.
pub(crate) fn protect(mut bytes: Vec<u8>, encrypt: bool) -> Result<Vec<u8>> {
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::{Foundation::LocalFree, Security::Cryptography::*};
    let input = CRYPT_INTEGER_BLOB {
        cbData: bytes.len() as u32,
        pbData: bytes.as_mut_ptr(),
    };
    unsafe {
        let mut out = std::mem::zeroed();
        let ok = if encrypt {
            CryptProtectData(&input, null(), null(), null_mut(), null(), 1, &mut out)
        } else {
            CryptUnprotectData(&input, null_mut(), null(), null_mut(), null(), 1, &mut out)
        };
        ensure!(ok != 0, "Не удалось открыть сессию Windows. Войдите заново");
        let data = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        LocalFree(out.pbData.cast());
        Ok(data)
    }
}
fn save(session: &V) -> Result<V> {
    let sealed = protect(serde_json::to_vec(session)?, true)?;
    update(|d| {
        d["session"] = json!(sealed);
        let st = &mut d["settings"];
        st["shikimori_token"] = json!("set");
        st["shikimori_client_id"] = session["client_id"].clone();
        st["shikimori_user"] = session["user"].clone();
        Ok(json!({"user":session["user"]}))
    })
}
fn exchange(session: &mut V, code: Option<&str>) -> Result<()> {
    let mut b = json!({"client_id":session["client_id"],"client_secret":session["client_secret"],"redirect_uri":"urn:ietf:wg:oauth:2.0:oob"});
    if let Some(c) = code {
        b["grant_type"] = json!("authorization_code");
        b["code"] = json!(c)
    } else {
        b["grant_type"] = json!("refresh_token");
        b["refresh_token"] = session["refresh_token"].clone()
    }
    let data = request("POST", "/oauth/token", "", &b)?;
    ensure!(!s(&data["access_token"]).is_empty(), "Нет токена Shikimori");
    session["access_token"] = data["access_token"].clone();
    session["refresh_token"] = data["refresh_token"].clone();
    session["expires"] = json!(now() as i64 + n(&data["expires_in"]).max(60));
    Ok(())
}
fn auth(sess: &mut V, method: &str, path: &str, body: &V) -> Result<V> {
    if n(&sess["expires"]) <= now() as i64 + 30 {
        exchange(sess, None)?;
        save(sess)?;
    }
    request(method, path, s(&sess["access_token"]), body)
}
fn pull(d: &mut V, rates: &[V]) -> Result<V> {
    let mut added = 0;
    let mut updated = 0;
    let list = &mut d["items"];
    let mut id = next(list);
    for r in rates {
        let m = media(&r["anime"])?;
        let sid = n(&m["service_id"]);
        let a = if let Some(i) = find(list, "service_id", sid) {
            if list[i]["dirty"] == true {
                continue;
            }
            updated += 1;
            &mut list[i]
        } else {
            let v = list.as_array_mut().unwrap();
            v.push(json!({"id":id,"added_at":now()}));
            id += 1;
            added += 1;
            v.last_mut().unwrap()
        };
        let st = match s(&r["status"]) {
            "rewatching" => "WATCHING".to_owned(),
            x => x.to_uppercase(),
        };
        status(&st)?;
        merge(a, &m);
        let diff = a["list_status"] != st
            || n(&a["progress"]) != n(&r["episodes"])
            || n(&a["score"]) != n(&r["score"]) * 10;
        if diff {
            a["updated_at"] = json!(now())
        }
        merge(
            a,
            &json!({"list_status":st,"progress":n(&r["episodes"]),"score":n(&r["score"])*10,"notes":s(&r["text"]),"dirty":false}),
        )
    }
    Ok(json!({"fetched":rates.len(),"added":added,"updated":updated}))
}
pub fn account(op: &str, b: V) -> Result<V> {
    let _guard = ACCOUNT
        .try_lock()
        .map_err(|_| anyhow::anyhow!("Синхронизация уже выполняется"))?;
    if op == "logout" {
        return update(|d| {
            d["session"] = V::Null;
            for k in ["shikimori_user", "shikimori_token", "shikimori_last_sync"] {
                d["settings"][k] = V::Null
            }
            Ok(json!({"ok":true}))
        });
    }
    if op == "login" {
        let mut session = json!({"client_id":b["client_id"],"client_secret":b["client_secret"]});
        exchange(&mut session, Some(s(&b["code"])))?;
        let user = auth(&mut session, "GET", "/api/users/whoami", &V::Null)?;
        ensure!(n(&user["id"]) > 0, "Не удалось определить пользователя");
        session["user"] = user["nickname"].clone();
        session["id"] = user["id"].clone();
        return save(&session);
    }
    let mode = s(&b["mode"]);
    ensure!(matches!(mode, "full" | "pull" | "push"));
    sync(mode, None)
}

pub fn auto_push(item: &V, user: V) {
    let sid = n(&item["service_id"]);
    let episode = n(&item["progress"]);
    thread::spawn(move || {
        // Wait behind any active sync, then discard superseded watch events.
        let _guard = ACCOUNT.lock().unwrap();
        {
            let d = db();
            if d["settings"]["auto_push_shikimori"] != true
                || d["settings"]["shikimori_user"] != user
                || !d["session"].is_array()
                || !arr(&d["items"]).iter().any(|a| {
                    n(&a["service_id"]) == sid && n(&a["progress"]) == episode && a["dirty"] == true
                })
            {
                return;
            }
        }
        if let Err(err) = sync("push", Some((sid, episode))) {
            let _ = update(|d| {
                log(d, format!("Shikimori • #{sid}, эп. {episode} • {err}"));
                Ok(V::Null)
            });
        }
    });
}

fn sync(mode: &str, watched: Option<(i64, i64)>) -> Result<V> {
    let blob = db()["session"].clone();
    ensure!(blob.is_array(), "Войдите в Shikimori");
    let mut sess: V = serde_json::from_slice(&protect(serde_json::from_value(blob)?, false)?)?;
    let uid = n(&sess["id"]);
    let mut rates = vec![];
    for page in 1..=100 {
        let data = auth(
            &mut sess,
            "GET",
            &format!("/api/users/{uid}/anime_rates?limit=5000&page={page}"),
            &V::Null,
        )?;
        let rows = data.as_array().context("Нет списка Shikimori")?;
        rates.extend_from_slice(rows);
        if rows.len() < 5000 {
            break;
        }
    }
    let mut result = json!({});
    if mode != "push" {
        result["pull"] = update(|d| pull(d, &rates))?;
        queue_genres(false);
    }
    if mode != "pull" {
        let pending: Vec<_> = arr(&db()["items"])
            .iter()
            .filter(|a| a["dirty"] == true)
            .filter(|a| {
                watched
                    .is_none_or(|(sid, ep)| n(&a["service_id"]) == sid && n(&a["progress"]) == ep)
            })
            .cloned()
            .collect();
        let mut pushed = 0;
        for a in pending {
            let sid = n(&a["service_id"]);
            ensure!(sid > 0, "Нет связи с Shikimori");
            let old = rates.iter().find(|r| n(&r["anime"]["id"]) == sid);
            let mut st = s(&a["list_status"]).to_lowercase();
            if st == "watching" && old.is_some_and(|r| r["status"] == "rewatching") {
                st = "rewatching".into()
            }
            let mut payload = json!({"user_rate":{"status":st,"score":(n(&a["score"])+5)/10,"episodes":n(&a["progress"]),"text":s(&a["notes"])}});
            let response = if let Some(r) = old {
                let rid = n(&r["id"]);
                ensure!(rid > 0);
                for (key, field) in [
                    ("progress", "episodes"),
                    ("list_status", "status"),
                    ("score", "score"),
                    ("notes", "text"),
                ] {
                    if a["changed"][key] != true
                        && !(a["changed"].is_null() && key == "list_status")
                    {
                        payload["user_rate"].as_object_mut().unwrap().remove(field);
                    }
                }
                auth(
                    &mut sess,
                    "PATCH",
                    &format!("/api/v2/user_rates/{rid}"),
                    &payload,
                )?
            } else {
                merge(
                    &mut payload["user_rate"],
                    &json!({"user_id":uid,"target_id":sid,"target_type":"Anime"}),
                );
                auth(&mut sess, "POST", "/api/v2/user_rates", &payload)?
            };
            ensure!(
                n(&response["target_id"]) == sid,
                "Shikimori не подтвердил запись"
            );
            update(|d| {
                if let Some(i) = find(&d["items"], "service_id", sid) {
                    if d["items"][i] == a {
                        let saved = &mut d["items"][i];
                        saved["dirty"] = json!(false);
                        saved["changed"] = V::Null;
                        if let Some(r) = old {
                            if payload["user_rate"].get("score").is_none() {
                                saved["score"] = json!(n(&r["score"]) * 10)
                            }
                            if payload["user_rate"].get("text").is_none() {
                                saved["notes"] = json!(s(&r["text"]))
                            }
                            if payload["user_rate"].get("episodes").is_none() {
                                saved["progress"] = r["episodes"].clone()
                            }
                            if payload["user_rate"].get("status").is_none() {
                                saved["list_status"] = json!(if r["status"] == "rewatching" {
                                    "WATCHING".to_owned()
                                } else {
                                    s(&r["status"]).to_uppercase()
                                })
                            }
                        }
                    }
                }
                if let Some((_, ep)) = watched {
                    log(
                        d,
                        format!("Shikimori • {} • отправлено: {ep} эп.", s(&a["title"])),
                    );
                }
                Ok(V::Null)
            })?;
            pushed += 1
        }
        result["push"] = json!({"pushed":pushed});
        if watched.is_some() {
            return Ok(json!({"result":result}));
        }
        if mode == "push" {
            queue_genres(false);
        }
    }
    update(|d| {
        d["settings"]["shikimori_last_sync"] = json!(now());
        log(d, format!("Shikimori • {}", mode));
        Ok(json!({"result":result}))
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    use tiny_http::{Response, Server};
    #[test]
    fn rest_metadata_preserves_current_genres() {
        let mut item = json!({"genres":["Комедия","Романтика"]});
        let rest =
            json!({"id":41226,"name":"Uzaki","genres":[{"russian":"Комедия"}],"duration":23});
        merge(&mut item, &media(&rest).unwrap());
        assert_eq!(item["duration"], 23);
        assert_eq!(item["genres"], json!(["Комедия", "Романтика"]));
    }

    #[test]
    fn discover_genre_queries() -> Result<()> {
        let catalog = json!([{"id":8,"russian":"Драма","name":"Drama"},{"id":4,"name":"Comedy"}]);
        let mut q = Query::from([
            (
                "genres".into(),
                json!([" ДРАМА ", "Comedy", "drama"]).to_string(),
            ),
            ("q".into(), "A & B".into()),
            ("season".into(), "FALL".into()),
            ("year".into(), "2026".into()),
            ("page".into(), "2".into()),
        ]);
        let ids = genre_ids(&GenreFilter::parse(&q)?, &catalog);
        for (op, key, value) in [
            ("search", "search", "A & B"),
            ("season", "season", "fall_2026"),
        ] {
            let url = search_url(op, &q, ids.as_deref())?;
            let params: Query = url.query_pairs().into_owned().collect();
            assert_eq!(params["genre"], "4,8");
            assert_eq!(params[key], value);
            assert_eq!(params["page"], "2");
        }
        q.insert("genre_mode".into(), "any".into());
        assert!(genre_ids(&GenreFilter::parse(&q)?, &catalog).is_none());
        q.insert("genres".into(), json!(["Unknown"]).to_string());
        assert!(genre_ids(&GenreFilter::parse(&q)?, &catalog).is_none());
        Ok(())
    }

    #[test]
    fn advanced_catalog_queries() -> Result<()> {
        let mut q = Query::from([
            ("kind".into(), "movie,ova".into()),
            ("season".into(), "ALL".into()),
            ("year".into(), "2020".into()),
            ("page".into(), "3".into()),
            ("score".into(), "7.53".into()),
        ]);
        for (sort, order) in [
            ("score", "ranked"),
            ("popularity", "popularity"),
            ("episodes", "episodes"),
            ("aired_on", "aired_on"),
        ] {
            q.insert("order".into(), sort.into());
            let url = search_url("season", &q, Some("4,8"))?;
            let params: Query = url.query_pairs().into_owned().collect();
            assert_eq!(params["kind"], "movie,ova");
            assert_eq!(params["score"], "7");
            assert_eq!(params["genre"], "4,8");
            assert_eq!(params["season"], "2020");
            assert_eq!(params["order"], order);
            assert_eq!(params["page"], "3");
        }
        q.insert("score".into(), "10".into());
        let url = search_url("search", &q, None)?;
        assert!(url.query_pairs().any(|(k, v)| k == "score" && v == "9"));
        assert!(!url.query_pairs().any(|(k, _)| k == "search"));
        q.insert("kind".into(), "oad".into());
        assert!(search_url("search", &q, None).is_err());
        let mut rows = vec![json!({"service_id":42}), json!({"service_id":7})];
        attach_popularity(
            &mut rows,
            &json!({"data":{"animes":[
                {"id":"42","statusesStats":[{"count":3},{"count":7}]}
            ]}}),
        );
        assert_eq!(rows[0]["members"], 10);
        assert!(rows[1]["members"].is_null());
        Ok(())
    }

    #[test]
    fn discover_genre_matching() -> Result<()> {
        let response = json!({"data":{"animes":[
            {"id":"1","genres":[{"russian":"Драма","name":"Drama"},{"name":"Comedy"}]},
            {"id":"2","genres":[{"name":"Drama"}]},
            {"id":"3","genres":[]}
        ]}});
        let mut q = Query::from([("genres".into(), json!([" drama ", "COMEDY"]).to_string())]);
        let rows: Vec<_> = (1..=4).map(|id| json!({"service_id":id})).collect();
        for (mode, count) in [("all", 1), ("any", 2)] {
            q.insert("genre_mode".into(), mode.into());
            let mut items = rows.clone();
            filter_discover(&mut items, &GenreFilter::parse(&q)?, &response)?;
            assert_eq!(items, rows[..count]);
        }
        Ok(())
    }

    #[test]
    fn graphql_genres() {
        let result = parse_genres(&json!({"data":{"animes":[
            {"id":"52991","genres":[{"russian":"Драма"},{"russian":null,"name":"Adventure"}]},
            {"id":"1","genres":[]}
        ]}}))
        .unwrap();
        assert_eq!(result.len(), 1);
        assert_eq!(result[&52991], json!(["Драма", "Adventure"]));
        assert!(parse_genres(&json!({"errors":[{"message":"bad query"}]})).is_err());
        assert!(parse_genres(&json!({"data":{"animes":[{"id":"1"}]}})).is_err());
    }
    #[test]
    fn sync_on_loopback() -> Result<()> {
        fs::create_dir_all(&*DIR)?;
        *db() = load()?;
        let server = Server::http("127.0.0.1:0").unwrap();
        MOCK.set(format!("http://{}", server.server_addr()))
            .unwrap();
        let worker = thread::spawn(move || {
            for step in 0..11 {
                let mut req = server
                    .recv_timeout(Duration::from_secs(8))
                    .unwrap()
                    .unwrap();
                let mut raw = String::new();
                req.as_reader().read_to_string(&mut raw).unwrap();
                let body: V = serde_json::from_str(&raw).unwrap_or_default();
                let reply = match step {
                    0 => {
                        assert_eq!(req.url(), "/oauth/token");
                        assert_eq!(body["code"], "fixture");
                        json!({"access_token":"sample","refresh_token":"sample2","expires_in":86400})
                    }
                    1 => {
                        assert_eq!(req.url(), "/api/users/whoami");
                        json!({"id":42,"nickname":"tester"})
                    }
                    2 | 3 | 5 | 7 | 9 | 10 => {
                        assert!(req.url().starts_with("/api/users/42/anime_rates?"));
                        json!([{"id":765,"status":"watching","anime":{"id":12,"name":"Show","episodes":24},"score":if step==2{7}else{9},"text":"keep","episodes":if step>=9{6}else{3}}])
                    }
                    _ => {
                        assert_eq!(req.method().as_str(), "PATCH");
                        assert_eq!(req.url(), "/api/v2/user_rates/765");
                        assert_eq!(body, json!({"user_rate":{"episodes":step / 2 + 2}}));
                        if step == 6 {
                            req.respond(Response::empty(403)).unwrap();
                            continue;
                        }
                        json!({"target_id":12})
                    }
                };
                req.respond(Response::from_string(reply.to_string()))
                    .unwrap();
            }
        });
        account(
            "login",
            json!({"code":"fixture","client_id":"test","client_secret":"example"}),
        )?;
        account("sync", json!({"mode":"pull"}))?;
        assert_eq!(db()["settings"]["auto_push_shikimori"], true);
        update(|d| {
            d["settings"]["auto_push_shikimori"] = json!(false);
            Ok(V::Null)
        })?;
        edit(1, "progress", &json!({"delta":1}))?;
        account("sync", json!({"mode":"full"}))?;
        assert_eq!(item(1)?["progress"], 4);
        assert_eq!(arr(&db()["episode_activity"]).len(), 1);
        assert_eq!(db()["episode_activity"][0]["from"], 3);
        assert_eq!(db()["episode_activity"][0]["to"], 4);
        assert_eq!(item(1)?["score"], 90);
        assert_eq!(item(1)?["notes"], "keep");
        assert_eq!(item(1)?["dirty"], false);
        update(|d| {
            d["settings"]["auto_push_shikimori"] = json!(true);
            Ok(V::Null)
        })?;
        add(json!({"service_id":13,"title":"Draft"}), "PLANNED")?;
        for (episode, message) in [(5, "HTTP 403"), (6, "отправлено")] {
            let rev = REV.load(Ordering::Relaxed);
            // The same resolve operation is used by the local playback timer.
            let saved = edit(1, "resolve", &json!({"episode":episode,"service_id":12}))?;
            assert_eq!(saved["item"]["dirty"], true);
            let start = Instant::now();
            while !s(&db()["activity"][0]["message"]).contains(message) {
                ensure!(
                    start.elapsed() < Duration::from_secs(8),
                    "missing {message}"
                );
                thread::sleep(Duration::from_millis(20));
            }
            drop(ACCOUNT.lock().unwrap());
            assert!(REV.load(Ordering::Relaxed) >= rev + 2);
            assert_eq!(item(1)?["progress"], episode);
            assert_eq!(arr(&db()["episode_activity"]).len(), episode as usize - 3);
            assert_eq!(item(1)?["dirty"], episode == 5);
            assert_eq!(item(2)?["dirty"], true);
        }
        let history = db()["episode_activity"].clone();
        assert!(edit(1, "resolve", &json!({"episode":6,"service_id":12})).is_err());
        for _ in 0..2 {
            account("sync", json!({"mode":"pull"}))?;
            assert_eq!(item(1)?["progress"], 6);
            assert_eq!(db()["episode_activity"], history);
        }
        worker.join().unwrap();
        account("logout", json!({}))?;
        edit(1, "progress", &json!({"delta":-1}))?;
        edit(1, "edit", &json!({"list_status":"COMPLETED","progress":24,
            "entered_progress":5,"total_episodes":24,"score":70,"notes":"changed"}))?;
        edit(1, "delete", &json!({}))?;
        assert_eq!(load()?["episode_activity"], history);
        fs::remove_file(DIR.join("library.json"))?;
        fs::remove_dir(&*DIR)?;
        Ok(())
    }
    #[test]
    fn pulls_never_create_local_activity() {
        let mut d = json!({"items":[], "episode_activity":[{"ts":101,"from":1,"to":2}]});
        let history = d["episode_activity"].clone();
        for (episodes, score) in [(3,7), (3,7), (3,9), (6,9), (6,9), (2,9)] {
            let rate = json!({"anime":{"id":12,"name":"Show"},"status":"watching",
                "episodes":episodes,"score":score});
            pull(&mut d, &[rate]).unwrap();
            assert_eq!(d["items"][0]["progress"], episodes);
            assert_eq!(d["episode_activity"], history);
        }
    }

    #[test]
    fn drafts() {
        let mut d = json!({"items":[{"id":1,"service_id":1,"dirty":true,"progress":9}]});
        let mut r = json!({"anime":{"id":1,"name":"A"},"status":"on_hold","episodes":2,"score":7});
        pull(&mut d, &[r.clone()]).unwrap();
        assert_eq!(d["items"][0]["progress"], 9);
        r["anime"]["id"] = json!(2);
        pull(&mut d, &[r]).unwrap();
        assert_eq!(d["items"][1]["score"], 70);
        assert_eq!(d["items"][1]["list_status"], "ON_HOLD")
    }
    #[test]
    fn credentials() {
        let data = b"test".to_vec();
        let encrypted = protect(data.clone(), true).unwrap();
        assert_ne!(encrypted, data);
        assert_eq!(protect(encrypted, false).unwrap(), data)
    }
}
