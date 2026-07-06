//! Model-free project detection: each immediate subfolder of the root is one
//! project, typed via marker files (spec E1, §7). Fast — runs on folder pick.

use serde::Serialize;
use std::path::Path;

#[derive(Debug, Clone, Serialize)]
pub struct TypeProfile {
    pub type_id: &'static str,
    pub display_name: &'static str,
    pub marker_files: &'static [&'static str],
    /// (artifact id, human label, severity when absent)
    pub expected_artifacts: &'static [(&'static str, &'static str, &'static str)],
}

const COMMON_ARTIFACTS: &[(&str, &str, &str)] = &[
    ("readme", "README", "critical"),
    ("license", "LICENSE", "suggested"),
    ("gitignore", ".gitignore", "suggested"),
    ("tests", "Test suite", "critical"),
    ("ci", "CI configuration", "critical"),
];

pub const TYPE_PROFILES: &[TypeProfile] = &[
    TypeProfile {
        type_id: "node",
        display_name: "node",
        marker_files: &["package.json"],
        expected_artifacts: COMMON_ARTIFACTS,
    },
    TypeProfile {
        type_id: "python",
        display_name: "python",
        marker_files: &["pyproject.toml", "requirements.txt", "setup.py", "Pipfile"],
        expected_artifacts: COMMON_ARTIFACTS,
    },
    TypeProfile {
        type_id: "rust",
        display_name: "rust",
        marker_files: &["Cargo.toml"],
        expected_artifacts: COMMON_ARTIFACTS,
    },
    TypeProfile {
        type_id: "dotnet",
        display_name: ".net",
        marker_files: &["*.csproj", "*.sln", "*.fsproj"],
        expected_artifacts: COMMON_ARTIFACTS,
    },
    TypeProfile {
        type_id: "godot",
        display_name: "godot",
        marker_files: &["project.godot"],
        expected_artifacts: &[
            ("readme", "README", "suggested"),
            ("license", "LICENSE", "optional"),
            ("gitignore", ".gitignore", "suggested"),
        ],
    },
    TypeProfile {
        type_id: "go",
        display_name: "go",
        marker_files: &["go.mod"],
        expected_artifacts: COMMON_ARTIFACTS,
    },
    TypeProfile {
        type_id: "java",
        display_name: "java",
        marker_files: &["pom.xml", "build.gradle", "build.gradle.kts"],
        expected_artifacts: COMMON_ARTIFACTS,
    },
    TypeProfile {
        type_id: "generic",
        display_name: "generic",
        marker_files: &[],
        expected_artifacts: &[
            ("readme", "README", "suggested"),
            ("gitignore", ".gitignore", "optional"),
        ],
    },
];

pub fn profile_for(type_id: &str) -> &'static TypeProfile {
    TYPE_PROFILES
        .iter()
        .find(|p| p.type_id == type_id)
        .unwrap_or_else(|| TYPE_PROFILES.last().expect("generic profile exists"))
}

fn dir_has_marker(dir: &Path, marker: &str) -> bool {
    if let Some(suffix) = marker.strip_prefix("*.") {
        std::fs::read_dir(dir)
            .map(|rd| {
                rd.flatten().any(|e| {
                    e.path()
                        .extension()
                        .map(|x| x.eq_ignore_ascii_case(suffix))
                        .unwrap_or(false)
                })
            })
            .unwrap_or(false)
    } else {
        dir.join(marker).exists()
    }
}

/// First/strongest marker match sets the type; no marker → generic (spec §7).
pub fn type_of(dir: &Path) -> &'static TypeProfile {
    for p in TYPE_PROFILES {
        if p.marker_files.iter().any(|m| dir_has_marker(dir, m)) {
            return p;
        }
    }
    profile_for("generic")
}

/// Quick tech-chip extraction from manifests — top dependencies + language.
pub fn detect_tech(dir: &Path, type_id: &str) -> Vec<String> {
    let mut tech: Vec<String> = Vec::new();
    match type_id {
        "node" => {
            if let Ok(text) = std::fs::read_to_string(dir.join("package.json")) {
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(&text) {
                    let interesting = [
                        "react", "vue", "svelte", "next", "astro", "express", "nest",
                        "fastify", "vite", "electron", "typescript",
                    ];
                    for section in ["dependencies", "devDependencies"] {
                        if let Some(deps) = v.get(section).and_then(|d| d.as_object()) {
                            for key in interesting {
                                if let Some(ver) = deps.get(key).and_then(|x| x.as_str()) {
                                    let major = ver
                                        .trim_start_matches(['^', '~', '>', '=', ' '])
                                        .split('.')
                                        .next()
                                        .unwrap_or("");
                                    let chip = if major.chars().all(|c| c.is_ascii_digit())
                                        && !major.is_empty()
                                    {
                                        format!("{key} {major}")
                                    } else {
                                        key.to_string()
                                    };
                                    if !tech.contains(&chip) {
                                        tech.push(chip);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        "python" => {
            let mut text = std::fs::read_to_string(dir.join("requirements.txt")).unwrap_or_default();
            text.push_str(&std::fs::read_to_string(dir.join("pyproject.toml")).unwrap_or_default());
            let lower = text.to_lowercase();
            for key in ["django", "flask", "fastapi", "pandas", "numpy", "airflow", "pytorch", "torch"] {
                if lower.contains(key) && !tech.contains(&key.to_string()) {
                    tech.push(key.to_string());
                }
            }
        }
        "rust" => {
            if let Ok(text) = std::fs::read_to_string(dir.join("Cargo.toml")) {
                for key in ["tokio", "actix", "axum", "clap", "serde", "tauri"] {
                    if text.contains(key) && !tech.contains(&key.to_string()) {
                        tech.push(key.to_string());
                    }
                }
            }
        }
        "godot" => tech.push("gdscript".into()),
        _ => {}
    }
    tech.truncate(6);
    tech
}

#[derive(Debug, Clone, Serialize)]
pub struct DetectedProject {
    pub name: String,
    pub abs_path: String,
    pub type_id: String,
    pub tech: Vec<String>,
    pub readable: bool,
}

/// Enumerate project folders under `root`. Depth 1 = immediate subfolders (spec
/// default); depth 2 also descends one level into folders with no marker.
pub fn detect_projects(root: &Path, depth: i64) -> std::io::Result<Vec<DetectedProject>> {
    let mut out = Vec::new();
    collect(root, depth.max(1), &mut out)?;
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(out)
}

fn collect(dir: &Path, levels_left: i64, out: &mut Vec<DetectedProject>) -> std::io::Result<()> {
    let entries = std::fs::read_dir(dir)?;
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') || name == "node_modules" || name == "__pycache__" {
            continue;
        }
        let readable = std::fs::read_dir(&path).is_ok();
        if !readable {
            out.push(DetectedProject {
                name,
                abs_path: path.to_string_lossy().to_string(),
                type_id: "generic".into(),
                tech: vec![],
                readable: false,
            });
            continue;
        }
        let profile = type_of(&path);
        if profile.type_id == "generic" && levels_left > 1 && !path.join(".git").exists() {
            // No marker here — treat as a grouping folder and look one level down.
            collect(&path, levels_left - 1, out)?;
            continue;
        }
        let tech = detect_tech(&path, profile.type_id);
        out.push(DetectedProject {
            name,
            abs_path: path.to_string_lossy().to_string(),
            type_id: profile.type_id.to_string(),
            tech,
            readable: true,
        });
    }
    Ok(())
}

/// Artifact presence checks driving the Missing-pieces axis (deterministic part).
pub fn artifact_present(dir: &Path, artifact_id: &str) -> bool {
    match artifact_id {
        "readme" => ["README.md", "README", "readme.md", "README.rst", "README.txt"]
            .iter()
            .any(|f| dir.join(f).exists()),
        "license" => ["LICENSE", "LICENSE.md", "LICENSE.txt", "COPYING"]
            .iter()
            .any(|f| dir.join(f).exists()),
        "gitignore" => dir.join(".gitignore").exists(),
        "tests" => {
            let dirs = ["tests", "test", "__tests__", "spec", "e2e"];
            if dirs.iter().any(|d| dir.join(d).is_dir()) {
                return true;
            }
            has_file_matching(dir, 2, &|name| {
                name.contains(".test.") || name.contains(".spec.") || name.starts_with("test_")
            })
        }
        "ci" => {
            let gh = dir.join(".github").join("workflows");
            let gh_has = std::fs::read_dir(&gh)
                .map(|rd| rd.flatten().next().is_some())
                .unwrap_or(false);
            gh_has
                || dir.join(".gitlab-ci.yml").exists()
                || dir.join(".circleci").is_dir()
                || dir.join("azure-pipelines.yml").exists()
        }
        _ => false,
    }
}

fn has_file_matching(dir: &Path, depth: u32, pred: &dyn Fn(&str) -> bool) -> bool {
    if depth == 0 {
        return false;
    }
    if let Ok(rd) = std::fs::read_dir(dir) {
        for entry in rd.flatten() {
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().to_lowercase();
            if path.is_file() && pred(&name) {
                return true;
            }
            if path.is_dir()
                && !name.starts_with('.')
                && name != "node_modules"
                && name != "target"
                && name != "__pycache__"
                && has_file_matching(&path, depth - 1, pred)
            {
                return true;
            }
        }
    }
    false
}

/// Compact 2-level file tree used as model context.
pub fn file_tree_sample(dir: &Path, max_entries: usize) -> String {
    let mut lines = Vec::new();
    if let Ok(rd) = std::fs::read_dir(dir) {
        let mut entries: Vec<_> = rd.flatten().collect();
        entries.sort_by_key(|e| e.file_name());
        for entry in entries {
            if lines.len() >= max_entries {
                lines.push("…".into());
                break;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            if name == "node_modules" || name == ".git" || name == "target" || name == "__pycache__"
            {
                lines.push(format!("{name}/ (skipped)"));
                continue;
            }
            let path = entry.path();
            if path.is_dir() {
                lines.push(format!("{name}/"));
                if let Ok(sub) = std::fs::read_dir(&path) {
                    let mut subs: Vec<_> = sub.flatten().collect();
                    subs.sort_by_key(|e| e.file_name());
                    for s in subs.into_iter().take(12) {
                        if lines.len() >= max_entries {
                            break;
                        }
                        let sname = s.file_name().to_string_lossy().to_string();
                        let suffix = if s.path().is_dir() { "/" } else { "" };
                        lines.push(format!("  {sname}{suffix}"));
                    }
                }
            } else {
                lines.push(name);
            }
        }
    }
    lines.join("\n")
}
