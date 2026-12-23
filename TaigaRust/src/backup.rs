use super::*;
fn xml(v: &V) -> String {
    s(v).replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}
const STATES: [(&str, &str); 5] = [
    ("Watching", "WATCHING"),
    ("Completed", "COMPLETED"),
    ("On-Hold", "ON_HOLD"),
    ("Dropped", "DROPPED"),
    ("Plan to Watch", "PLANNED"),
];
fn to_xml(items: &[V]) -> String {
    let mut out = String::from("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<myanimelist>\n");
    for a in items {
        let st = STATES
            .iter()
            .find(|x| x.1 == a["list_status"])
            .map_or("Plan to Watch", |x| x.0);
        out += &format!(
            "<anime><series_animedb_id>{}</series_animedb_id><series_title>{}</series_title><series_episodes>{}</series_episodes><my_status>{st}</my_status><my_watched_episodes>{}</my_watched_episodes><my_score>{}</my_score><my_comments>{}</my_comments><update_on_import>1</update_on_import></anime>\n",
            n(&a["service_id"]),
            xml(&a["title"]),
            n(&a["total_episodes"]),
            n(&a["progress"]),
            (n(&a["score"]) + 5) / 10,
            xml(&a["notes"])
        );
    }
    out + "</myanimelist>"
}
pub fn export(fmt: &str) -> Result<V> {
    let items = db()["items"].clone();
    let data = match fmt {
        "xml" => to_xml(arr(&items)),
        "json" => serde_json::to_string_pretty(&items)?,
        _ => bail!("Неверный формат"),
    };
    let desktop =
        PathBuf::from(std::env::var_os("USERPROFILE").context("Профиль Windows")?).join("Desktop");
    let dir = if !cfg!(feature = "ui-test") && desktop.is_dir() {
        desktop
    } else {
        DIR.clone()
    };
    let path = dir.join(format!("TaigaRust-{}.{fmt}", now()));
    fs::File::create_new(&path)?.write_all(data.as_bytes())?;
    Ok(json!({"path":path}))
}
fn parse_xml(raw: &str) -> Result<Vec<V>> {
    let doc = roxmltree::Document::parse(raw)?;
    let mut rows = vec![];
    for node in doc.descendants().filter(|x| x.has_tag_name("anime")) {
        let field = |key: &str| {
            node.children()
                .find(|x| x.has_tag_name(key))
                .and_then(|x| x.text())
                .unwrap_or("")
                .trim()
        };
        let num = |key: &str| field(key).parse::<u32>().unwrap_or(0);
        let st = STATES
            .iter()
            .find(|x| x.0.eq_ignore_ascii_case(field("my_status")))
            .context("Неизвестный статус MAL")?
            .1;
        rows.push(json!({"title":field("series_title"),"service_id":num("series_animedb_id"),"list_status":st,"total_episodes":num("series_episodes"),"progress":num("my_watched_episodes"),"score":num("my_score").min(10)*10,"notes":field("my_comments")}))
    }
    Ok(rows)
}
pub fn import(kind: &str, raw: &str) -> Result<V> {
    let rows = if kind == "mal" {
        parse_xml(raw)?
    } else {
        let data: V = serde_json::from_str(raw)?;
        data.as_array()
            .or_else(|| data["items"].as_array())
            .or_else(|| data["anime"].as_array())
            .context("Нужен список TaigaRust JSON")?
            .clone()
    };
    ensure!(!rows.is_empty(), "Пустой список");
    update(|d| {
        let list = &mut d["items"];
        let mut id = next(list);
        let mut added = 0;
        let mut updated = 0;
        for v in rows {
            let sid = v["service_id"]
                .as_i64()
                .context("Нет идентификатора Shikimori")?;
            ensure!(sid > 0 && !s(&v["title"]).is_empty(), "Неверный тайтл");
            status(s(&v["list_status"]))?;
            let a = if let Some(i) = find(list, "service_id", sid) {
                updated += 1;
                &mut list[i]
            } else {
                let l = list.as_array_mut().unwrap();
                l.push(json!({"id":id,"added_at":now()}));
                id += 1;
                added += 1;
                l.last_mut().unwrap()
            };
            for k in [
                "title",
                "title_english",
                "title_native",
                "cover",
                "notes",
                "season",
                "format",
                "airing_status",
                "list_status",
            ] {
                if v[k].is_string() {
                    a[k] = v[k].clone()
                }
            }
            for k in ["synonyms", "genres"] {
                if v[k].is_array() {
                    a[k] = json!(arr(&v[k]).iter().filter_map(V::as_str).collect::<Vec<_>>())
                }
            }
            for k in ["progress", "total_episodes", "score"] {
                a[k] = json!(n(&v[k]).clamp(0, if k == "score" { 100 } else { 100000 }))
            }
            a["service_id"] = json!(sid);
            a["changed"] = json!({"progress":true,"score":true,"notes":true,"list_status":true});
            dirty(a);
        }
        log(
            d,
            format!("Импорт • добавлено {added}, обновлено {updated}"),
        );
        Ok(json!({"imported":added,"updated":updated}))
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn roundtrip() {
        let a = json!({"service_id":123,"title":"A & B","notes":"<3","progress":3,"score":70,"list_status":"ON_HOLD","total_episodes":12});
        assert_eq!(parse_xml(&to_xml(&[a.clone()])).unwrap(), vec![a])
    }
}
