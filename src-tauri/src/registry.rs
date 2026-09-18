//! Outdated-tech deterministic half: manifest parsing, registry lookups
//! (npm / PyPI / NuGet — spec Decision 3), lenient version diff. The model
//! never invents versions (spec §7). This is the app's ONLY network touchpoint
//! and is disabled entirely by offline mode (spec §9).

use serde_json::Value;
use std::path::Path;

#[derive(Debug, Clone)]
pub struct ManifestDep {
    pub ecosystem: &'static str,
    pub name: String,
    pub installed: String,
}

/// Compare two dotted versions leniently (handles npm semver, PEP 440-ish and
/// NuGet versions well enough for gap classification).
fn numeric_parts(v: &str) -> Vec<i64> {
    v.trim()
        .trim_start_matches(['^', '~', '>', '<', '=', 'v', ' '])
        .split(['.', '-', '+'])
        .map_while(|p| {
            let digits: String = p.chars().take_while(|c| c.is_ascii_digit()).collect();
            digits.parse::<i64>().ok()
        })
        .collect()
}

/// Returns (gap kind, count): e.g. react 17→19 = ("major", 2).
pub fn version_gap(installed: &str, latest: &str) -> (String, i64) {
    let a = numeric_parts(installed);
    let b = numeric_parts(latest);
    let get = |v: &Vec<i64>, i: usize| v.get(i).copied().unwrap_or(0);
    if get(&b, 0) > get(&a, 0) {
        ("major".into(), get(&b, 0) - get(&a, 0))
    } else if get(&b, 0) == get(&a, 0) && get(&b, 1) > get(&a, 1) {
        ("minor".into(), get(&b, 1) - get(&a, 1))
    } else if get(&b, 0) == get(&a, 0) && get(&b, 1) == get(&a, 1) && get(&b, 2) > get(&a, 2) {
        ("patch".into(), get(&b, 2) - get(&a, 2))
    } else {
        ("current".into(), 0)
    }
}

pub fn gap_severity(gap: &str, count: i64) -> Option<String> {
    match gap {
        "major" => Some(if count >= 2 { "critical" } else { "suggested" }.into()),
        "minor" => Some(if count >= 5 { "suggested" } else { "optional" }.into()),
        "patch" => Some("optional".into()),
        _ => None,
    }
}

fn clean_version(raw: &str) -> Option<String> {
    let v = raw.trim().trim_matches('"').trim_start_matches(['^', '~', '=', 'v']);
    let v = v.trim_start_matches(">=").trim_start_matches("==").trim();
    let first = v.split([',', ' ', ';']).next().unwrap_or("");
    if first.chars().next().map(|c| c.is_ascii_digit()) == Some(true) {
        Some(first.to_string())
    } else {
        None // workspace:, git urls, *, latest — skip cleanly
    }
}

/// Parse the dependency manifests we support at launch (spec §11: package.json,
/// requirements.txt, pyproject.toml [project.dependencies], *.csproj).
pub fn parse_manifests(dir: &Path) -> Vec<ManifestDep> {
    let mut deps = Vec::new();

    // npm — package.json
    if let Ok(text) = std::fs::read_to_string(dir.join("package.json")) {
        if let Ok(v) = serde_json::from_str::<Value>(&text) {
            for section in ["dependencies", "devDependencies"] {
                if let Some(map) = v.get(section).and_then(|d| d.as_object()) {
                    for (name, ver) in map {
                        if let Some(installed) = ver.as_str().and_then(clean_version) {
                            deps.push(ManifestDep {
                                ecosystem: "npm",
                                name: name.clone(),
                                installed,
                            });
                        }
                    }
                }
            }
        }
    }

    // PyPI — requirements.txt
    if let Ok(text) = std::fs::read_to_string(dir.join("requirements.txt")) {
        for line in text.lines() {
            let line = line.trim();
            if line.is_empty() || line.starts_with(['#', '-']) {
                continue;
            }
            for sep in ["==", ">=", "~="] {
                if let Some((name, ver)) = line.split_once(sep) {
                    let name = name.trim().trim_end_matches(']').split('[').next().unwrap_or("").to_string();
                    if let Some(installed) = clean_version(ver) {
                        if !name.is_empty() {
                            deps.push(ManifestDep { ecosystem: "pypi", name, installed });
                        }
                    }
                    break;
                }
            }
        }
    }

    // PyPI — pyproject.toml [project] dependencies (line-based, good enough
    // for pinned/min-bound entries without a TOML dependency).
    if let Ok(text) = std::fs::read_to_string(dir.join("pyproject.toml")) {
        let mut in_deps = false;
        for line in text.lines() {
            let t = line.trim();
            if t.starts_with("dependencies") && t.contains('[') {
                in_deps = true;
            }
            if in_deps {
                for part in t.split(['[', ']', ',']) {
                    let entry = part.trim().trim_matches('"').trim_matches('\'');
                    for sep in ["==", ">="] {
                        if let Some((name, ver)) = entry.split_once(sep) {
                            let name = name.trim().split('[').next().unwrap_or("").to_string();
                            if let Some(installed) = clean_version(ver) {
                                if !name.is_empty()
                                    && !deps.iter().any(|d: &ManifestDep| {
                                        d.ecosystem == "pypi" && d.name == name
                                    })
                                {
                                    deps.push(ManifestDep { ecosystem: "pypi", name, installed });
                                }
                            }
                            break;
                        }
                    }
                }
                if t.ends_with(']') && !t.starts_with("dependencies") {
                    in_deps = false;
                }
            }
        }
    }

    // NuGet — *.csproj PackageReference
    if let Ok(rd) = std::fs::read_dir(dir) {
        for entry in rd.flatten() {
            let path = entry.path();
            let is_csproj = path
                .extension()
                .map(|e| e.eq_ignore_ascii_case("csproj"))
                .unwrap_or(false);
            if !is_csproj {
                continue;
            }
            if let Ok(text) = std::fs::read_to_string(&path) {
                for line in text.lines() {
                    if !line.contains("PackageReference") {
                        continue;
                    }
                    let name = extract_attr(line, "Include");
                    let ver = extract_attr(line, "Version");
                    if let (Some(name), Some(ver)) = (name, ver) {
                        if let Some(installed) = clean_version(&ver) {
                            deps.push(ManifestDep { ecosystem: "nuget", name, installed });
                        }
                    }
                }
            }
        }
    }

    deps.truncate(60); // bound registry traffic per project
    deps
}

fn extract_attr(line: &str, attr: &str) -> Option<String> {
    let needle = format!("{attr}=\"");
    let start = line.find(&needle)? + needle.len();
    let rest = &line[start..];
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}

/// Latest stable version from the public registry for one dependency.
pub async fn latest_version(
    client: &reqwest::Client,
    ecosystem: &str,
    name: &str,
) -> Option<String> {
    let timeout = std::time::Duration::from_secs(8);
    match ecosystem {
        "npm" => {
            let url = format!("https://registry.npmjs.org/{}/latest", name.replace('/', "%2F"));
            let v: Value = client.get(url).timeout(timeout).send().await.ok()?.json().await.ok()?;
            v.get("version").and_then(|x| x.as_str()).map(String::from)
        }
        "pypi" => {
            let url = format!("https://pypi.org/pypi/{name}/json");
            let v: Value = client.get(url).timeout(timeout).send().await.ok()?.json().await.ok()?;
            v.get("info")
                .and_then(|i| i.get("version"))
                .and_then(|x| x.as_str())
                .map(String::from)
        }
        "nuget" => {
            let url = format!(
                "https://api.nuget.org/v3-flatcontainer/{}/index.json",
                name.to_lowercase()
            );
            let v: Value = client.get(url).timeout(timeout).send().await.ok()?.json().await.ok()?;
            let versions = v.get("versions")?.as_array()?;
            versions
                .iter()
                .filter_map(|x| x.as_str())
                .filter(|s| !s.contains('-')) // stable only
                .next_back()
                .map(String::from)
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn version_gap_reports_the_axis_of_the_jump() {
        assert_eq!(version_gap("1.2.3", "2.0.0").0, "major");
        assert_eq!(version_gap("1.2.3", "1.3.0").0, "minor");
        assert_eq!(version_gap("1.2.3", "1.2.4").0, "patch");
    }

    #[test]
    fn version_gap_treats_same_or_older_as_current() {
        assert_eq!(version_gap("0.2.0", "v0.2.0").0, "current");
        assert_eq!(version_gap("0.3.0", "v0.2.0").0, "current");
        assert_eq!(version_gap("1.0.0", "1.0.0").0, "current");
    }

    #[test]
    fn version_gap_tolerates_a_v_prefix_and_missing_parts() {
        assert_ne!(version_gap("0.1.0", "v0.2.0").0, "current");
        assert_eq!(version_gap("1", "1.0.0").0, "current");
        assert_eq!(version_gap("1.0", "1.1").0, "minor");
    }
}
