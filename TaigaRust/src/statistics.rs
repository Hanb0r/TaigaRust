use super::{V, arr, genre_names, json};
use std::collections::{BTreeMap, HashSet};

fn progress(value: &V) -> Option<u64> {
    value.as_u64().filter(|&p| p <= 100_000)
}

// Called only inside the existing local edit transaction. Remote snapshots
// and imports establish progress but contain no dated viewing events.
pub fn record_increase(d: &mut V, item: &V, previous: &V, entered: Option<&V>) {
    let (Some(from), Some(saved)) = (progress(previous), progress(&item["progress"])) else {
        return;
    };
    // Marking a title completed can fill in the entire season automatically.
    let to = entered.map_or(saved, |p| progress(p).unwrap_or(0).min(saved));
    if to <= from {
        return;
    }
    let history = &mut d["episode_activity"];
    if history.is_null() {
        *history = json!([]);
    }
    if let Some(events) = history.as_array_mut() {
        events.push(json!({
            "service_id": item["service_id"], "ts": item["updated_at"], "from": from, "to": to
        }));
    }
}

fn monthly(events: &[V], starts: [u64; 12], now: u64) -> [u64; 12] {
    let mut months = [0; 12];
    for event in events {
        if let Some(ts) = event["ts"].as_u64().filter(|&ts| ts > 0 && ts <= now)
            && let Some(index) = starts.iter().rposition(|&start| ts >= start)
            && let (Some(from), Some(to)) = (progress(&event["from"]), progress(&event["to"]))
        {
            months[index] += to.saturating_sub(from);
        }
    }
    months
}

fn count_content(
    counts: &mut BTreeMap<&'static str, u64>,
    (done, progress, format): (bool, u64, String),
) {
    let (key, units) = match format.as_str() {
        "TV" => ("tv", progress),
        "TV_SPECIAL" => ("tv_special", progress),
        "MOVIE" => ("movie", u64::from(done)),
        "OVA" => ("ova", progress),
        "OAD" => ("oad", progress),
        "ONA" => ("ona", progress),
        "SPECIAL" => ("special", progress),
        "MUSIC" => ("music", progress),
        _ => ("unclassified", progress),
    };
    *counts.entry(key).or_default() += units;
}

// The WebView supplies local calendar month boundaries in Unix seconds.
pub fn summary(d: &V, starts: [u64; 12], now: u64) -> V {
    let (mut completed, mut watched, mut unknown) = (0usize, 0usize, 0usize);
    let months = monthly(arr(&d["episode_activity"]), starts, now);
    let mut content = BTreeMap::new();
    let mut titles = std::collections::HashMap::new();
    let mut genres = BTreeMap::new();
    for item in arr(&d["items"]) {
        let progress = progress(&item["progress"]).unwrap_or(0);
        let done = item["list_status"] == "COMPLETED";
        if progress == 0 && !done {
            continue;
        }
        completed += usize::from(done);
        watched += 1;

        // Progress is cumulative. Keep one snapshot per Shikimori ID for
        // content counts only, leaving the existing title and genre metrics intact.
        let snapshot = (
            done,
            progress,
            super::s(&item["format"]).trim().to_ascii_uppercase(),
        );
        if let Some(id) = item["service_id"].as_u64().filter(|&id| id > 0) {
            let saved = titles.entry(id).or_insert_with(|| snapshot.clone());
            saved.0 |= done;
            saved.1 = saved.1.max(progress);
            if saved.2.is_empty() {
                saved.2 = snapshot.2;
            }
        } else {
            count_content(&mut content, snapshot);
        }

        let mut seen = HashSet::new();
        for name in genre_names(item) {
            let key = name.to_lowercase();
            if seen.insert(key.clone()) {
                let (_, count) = genres.entry(key).or_insert((name, 0usize));
                *count += 1;
            }
        }
        unknown += usize::from(seen.is_empty());
    }
    for snapshot in titles.into_values() {
        count_content(&mut content, snapshot);
    }
    let unclassified = content.remove("unclassified").unwrap_or_default();
    let total = content.values().sum::<u64>();
    json!({
        "total": total, "content": content, "unclassified": unclassified, "completed": completed, "watched": watched,
        "months": months, "genres": genres.into_values().collect::<Vec<_>>(), "unknown": unknown
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn calculate(items: V) -> V {
        summary(
            &json!({"items":items}),
            std::array::from_fn(|i| 100 + i as u64 * 10),
            215,
        )
    }

    #[test]
    fn counts_saved_progress_and_explicit_completions_independently() {
        let result = calculate(json!([
            {"progress":4,"list_status":"DROPPED","genres":[" Драма ","драма","Comedy"]},
            {"progress":2,"total_episodes":2,"list_status":"WATCHING","genres":["Comedy"]},
            {"list_status":"COMPLETED","total_episodes":12},
            {"list_status":"PLANNED","genres":["Drama"]},
            {"progress":3,"list_status":"COMPLETED","genres":[null," "]}
        ]));
        assert_eq!(result["unclassified"], 9);
        assert_eq!(result["completed"], 2);
        assert_eq!(result["watched"], 4);
        assert_eq!(result["unknown"], 2);
        assert_eq!(result["genres"], json!([["Comedy", 2], ["Драма", 1]]));
    }

    #[test]
    fn ignores_invalid_progress_and_handles_incomplete_metadata() {
        let empty = calculate(json!([]));
        assert_eq!(empty["total"], 0);
        assert_eq!(empty["genres"], json!([]));
        assert_eq!(
            calculate(json!([null, {}, {"progress":-1}, {"progress":"4"},
            {"progress":1.5}, {"progress":100001}])),
            empty
        );
        let result = calculate(json!([{"progress":1,"genres":"Action"}]));
        assert_eq!(result["unknown"], 1);
        assert_eq!(result["months"], empty["months"]);
    }

    #[test]
    fn only_dated_positive_changes_survive_missing_history_and_removal() {
        let d = json!({
            "items":[], "activity":[{"message":"Show • 9 эп.","ts":110}],
            "history":[{"progress":7,"ts":110}],
            "episode_activity":[
                {"from":2,"to":5,"ts":100}, {"from":0,"to":1,"ts":109},
                {"from":4,"to":6,"ts":110}, {"from":5,"to":6,"ts":215},
                {"from":1,"to":2,"ts":216}, {"from":1,"to":2,"ts":99},
                {"from":5,"to":1,"ts":111}, {"to":7,"ts":111}, {"from":1,"to":2},
                {"from":-1,"to":3,"ts":111}, null
            ]
        });
        let result = summary(&d, std::array::from_fn(|i| 100 + i as u64 * 10), 215);
        assert_eq!(
            result["months"],
            json!([4, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1])
        );
        assert_eq!(
            calculate(json!([{"progress":8,"updated_at":115}]))["months"],
            V::from(vec![0; 12])
        );
    }

    #[test]
    fn local_progress_excludes_automatic_status_fill_and_decreases() {
        let mut d = json!({});
        let item = json!({"service_id":1,"progress":12,"updated_at":111});
        record_increase(&mut d, &item, &json!(3), Some(&json!(3)));
        record_increase(&mut d, &item, &json!(13), None);
        record_increase(&mut d, &item, &json!(12), None);
        record_increase(&mut d, &item, &V::Null, None);
        assert!(d["episode_activity"].is_null());
        record_increase(&mut d, &item, &json!(3), Some(&json!(5)));
        assert_eq!(d["episode_activity"][0]["from"], 3);
        assert_eq!(d["episode_activity"][0]["to"], 5);
    }

    #[test]
    fn counts_partial_progress_by_explicit_format() {
        let result = calculate(json!([
            {"format":"tv","progress":3,"total_episodes":12},
            {"format":"TV","progress":2,"list_status":"DROPPED"},
            {"format":"tv_special","progress":1},
            {"format":"OVA","progress":2},
            {"format":"OAD","progress":3},
            {"format":"ONA","progress":4},
            {"format":"special","progress":5},
            {"format":"music","progress":6},
            {"format":"TV","total_episodes":25,"list_status":"COMPLETED"},
            {"format":"TV","list_status":"PLANNED"}
        ]));
        assert_eq!(
            result["content"],
            json!({"tv":5,"tv_special":1,"ova":2,"oad":3,"ona":4,"special":5,"music":6})
        );
        assert_eq!(result["total"], 26);
    }

    #[test]
    fn counts_only_completed_movies_once() {
        let result = calculate(json!([
            {"format":"MOVIE","list_status":"COMPLETED","progress":3},
            {"format":"movie","list_status":"COMPLETED"},
            {"format":"MOVIE","list_status":"COMPLETED","progress":0},
            {"format":"MOVIE","list_status":"WATCHING","progress":1}
        ]));
        assert_eq!(result["content"], json!({"movie":3}));
        assert_eq!(result["total"], 3);
    }

    #[test]
    fn does_not_guess_formats_from_titles_or_episode_counts() {
        let result = calculate(json!([
            {"progress":1,"total_episodes":1,"list_status":"COMPLETED"},
            {"format":"PV","progress":2},{"format":" ","progress":1},
            {"format":"OVA","title":"OAD","progress":1}
        ]));
        assert_eq!(result["unclassified"], 4);
        assert_eq!(result["total"], 1);
        assert_eq!(result["content"], json!({"ova":1}));
    }

    #[test]
    fn repeated_snapshots_do_not_add_progress_or_movies() {
        let result = calculate(json!([
            {"service_id":1,"format":"TV","progress":5},
            {"service_id":1,"format":"TV","progress":3},
            {"service_id":2,"format":"MOVIE","list_status":"COMPLETED"},
            {"service_id":2,"format":"MOVIE","list_status":"COMPLETED"}
        ]));
        assert_eq!(result["content"], json!({"tv":5,"movie":1}));
        assert_eq!(result["total"], 6);
    }
}
