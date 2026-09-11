//! Model-free project detection: each immediate subfolder of the root is one
//! project, typed via marker files (spec E1, §7). Fast — runs on folder pick.
//!
//! Every directory reached here is resolved through `paths::resolve_child`
//! before it is read: `Path::is_dir` follows symlinks, so without that guard a
//! link planted inside the chosen root would enrol an arbitrary folder as a
//! "project" and feed its contents to the model.

use crate::paths;
use serde::Serialize;
use std::collections::HashSet;
use std::path::{Path, PathBuf};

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
///
/// `root` is canonicalized first and every candidate is resolved against it, so
/// nothing outside the chosen folder can be enrolled as a project — see
/// [`crate::paths`]. Folders that resolve outside are skipped silently: they are
/// not the user's projects, so they are not theirs to report on.
pub fn detect_projects(root: &Path, depth: i64) -> std::io::Result<Vec<DetectedProject>> {
    let root = std::fs::canonicalize(root)?;
    let mut out = Vec::new();
    // Guards against a symlink cycle inside the root re-enrolling the same
    // real folder under two names.
    let mut visited: HashSet<PathBuf> = HashSet::new();
    visited.insert(root.clone());
    collect(&root, &root, depth.max(1), &mut out, &mut visited)?;
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(out)
}

fn collect(
    root: &Path,
    dir: &Path,
    levels_left: i64,
    out: &mut Vec<DetectedProject>,
    visited: &mut HashSet<PathBuf>,
) -> std::io::Result<()> {
    let entries = std::fs::read_dir(dir)?;
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') || name == "node_modules" || name == "__pycache__" {
            continue;
        }
        let raw = entry.path();
        // Resolve before any read: this is what rejects an out-of-root symlink,
        // which `raw.is_dir()` would happily report as a directory.
        let Some(path) = paths::resolve_child(root, &raw) else {
            // Either unresolvable (broken link, permission denied) or pointing
            // outside the root. Report the unreadable case so the user can see
            // the folder was noticed; stay silent about escapes.
            if raw.is_dir() && std::fs::canonicalize(&raw).is_err() {
                out.push(DetectedProject {
                    name,
                    abs_path: paths::display(&raw),
                    type_id: "generic".into(),
                    tech: vec![],
                    readable: false,
                });
            }
            continue;
        };
        if !path.is_dir() {
            continue;
        }
        if !visited.insert(path.clone()) {
            continue; // already enrolled through another link
        }
        let readable = std::fs::read_dir(&path).is_ok();
        if !readable {
            out.push(DetectedProject {
                name,
                abs_path: paths::display(&path),
                type_id: "generic".into(),
                tech: vec![],
                readable: false,
            });
            continue;
        }
        let profile = type_of(&path);
        if profile.type_id == "generic" && levels_left > 1 && !path.join(".git").exists() {
            // No marker here — treat as a grouping folder and look one level down.
            collect(root, &path, levels_left - 1, out, visited)?;
            continue;
        }
        let tech = detect_tech(&path, profile.type_id);
        out.push(DetectedProject {
            name,
            abs_path: paths::display(&path),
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

/// Descends at most `depth` levels below `dir`, never leaving it: `base` is the
/// canonical project root and every entry is resolved against it, so a symlink
/// inside the project cannot make an outside file count as a marker.
fn has_file_matching(dir: &Path, depth: u32, pred: &dyn Fn(&str) -> bool) -> bool {
    let Ok(base) = std::fs::canonicalize(dir) else {
        return false;
    };
    fn walk(base: &Path, dir: &Path, depth: u32, pred: &dyn Fn(&str) -> bool) -> bool {
        if depth == 0 {
            return false;
        }
        if let Ok(rd) = std::fs::read_dir(dir) {
            for entry in rd.flatten() {
                let name = entry.file_name().to_string_lossy().to_lowercase();
                let Some(path) = paths::resolve_child(base, &entry.path()) else {
                    continue;
                };
                if path.is_file() && pred(&name) {
                    return true;
                }
                if path.is_dir()
                    && !name.starts_with('.')
                    && name != "node_modules"
                    && name != "target"
                    && name != "__pycache__"
                    && walk(base, &path, depth - 1, pred)
                {
                    return true;
                }
            }
        }
        false
    }
    walk(&base, &base, depth, pred)
}

/// Compact 2-level file tree used as model context.
///
/// This text goes straight into a model prompt, so an entry that resolves
/// outside the project is marked and not descended into — the listing must not
/// become a way to read the surrounding filesystem.
pub fn file_tree_sample(dir: &Path, max_entries: usize) -> String {
    let Ok(base) = std::fs::canonicalize(dir) else {
        return String::new();
    };
    let mut lines = Vec::new();
    if let Ok(rd) = std::fs::read_dir(&base) {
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
            let Some(path) = paths::resolve_child(&base, &entry.path()) else {
                lines.push(format!("{name} (skipped — outside the project)"));
                continue;
            };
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
                        let Some(sp) = paths::resolve_child(&base, &s.path()) else {
                            continue;
                        };
                        let suffix = if sp.is_dir() { "/" } else { "" };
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::paths::testing::{symlink_dir, TmpDir};

    fn names(projects: &[DetectedProject]) -> Vec<String> {
        projects.iter().map(|p| p.name.clone()).collect()
    }

    /// The core escape: a symlink inside the chosen root that points at a folder
    /// outside it. `Path::is_dir` follows the link, so an unguarded walker would
    /// enrol the target as a project and feed its files to the model.
    #[test]
    fn symlink_out_of_root_is_not_enrolled_as_a_project() {
        let tmp = TmpDir::new("detect-escape");
        let root = tmp.dir("root");
        tmp.dir("root/real-project");
        let outside = tmp.dir("outside-secrets");
        tmp.file("outside-secrets/id_rsa", "PRIVATE KEY");

        let link = root.join("stolen");
        if symlink_dir(&outside, &link).is_none() {
            eprintln!("skipping: platform refused to create a directory symlink");
            return;
        }
        assert!(link.is_dir(), "the link must look like a directory for this test to mean anything");

        let found = detect_projects(&root, 1).expect("detect");
        let found = names(&found);
        assert!(found.contains(&"real-project".to_string()), "genuine project missing: {found:?}");
        assert!(!found.contains(&"stolen".to_string()), "followed a symlink out of the root: {found:?}");
    }

    /// Same escape one level down, where depth-2 detection descends through a
    /// grouping folder.
    #[test]
    fn symlink_out_of_root_is_not_enrolled_at_depth_two() {
        let tmp = TmpDir::new("detect-escape2");
        let root = tmp.dir("root");
        tmp.dir("root/group/inner-project");
        tmp.file("root/group/inner-project/package.json", "{}");
        let outside = tmp.dir("outside");
        tmp.file("outside/package.json", "{}");

        let link = root.join("group").join("stolen");
        if symlink_dir(&outside, &link).is_none() {
            eprintln!("skipping: platform refused to create a directory symlink");
            return;
        }

        let found = names(&detect_projects(&root, 2).expect("detect"));
        assert!(found.contains(&"inner-project".to_string()), "genuine project missing: {found:?}");
        assert!(!found.contains(&"stolen".to_string()), "followed a symlink out of the root: {found:?}");
    }

    /// A link that stays inside the root is legitimate, but must not enrol the
    /// same folder twice under two names.
    #[test]
    fn symlink_inside_root_does_not_duplicate_a_project() {
        let tmp = TmpDir::new("detect-dup");
        let root = tmp.dir("root");
        let real = tmp.dir("root/real-project");
        tmp.file("root/real-project/package.json", "{}");

        if symlink_dir(&real, &root.join("alias")).is_none() {
            eprintln!("skipping: platform refused to create a directory symlink");
            return;
        }

        let found = detect_projects(&root, 1).expect("detect");
        assert_eq!(found.len(), 1, "the same folder was enrolled twice: {:?}", names(&found));
    }

    /// A link pointing back at an ancestor must not send the walk round in a
    /// circle or re-enrol the root's own children.
    #[test]
    fn symlink_cycle_terminates() {
        let tmp = TmpDir::new("detect-cycle");
        let root = tmp.dir("root");
        tmp.dir("root/group/project");

        if symlink_dir(&root, &root.join("group").join("loop")).is_none() {
            eprintln!("skipping: platform refused to create a directory symlink");
            return;
        }

        // The assertion is that this returns at all, with a sane result.
        let found = detect_projects(&root, 2).expect("detect");
        assert!(found.len() < 10, "cycle produced runaway results: {:?}", names(&found));
    }

    /// The root is canonicalized, so a path spelled with `..` finds the same
    /// projects as the direct spelling rather than being treated as new.
    #[test]
    fn root_is_canonicalized_before_walking() {
        let tmp = TmpDir::new("detect-canon");
        let root = tmp.dir("root");
        tmp.dir("root/project-a");
        tmp.dir("sibling");

        let indirect = root.join("..").join("root");
        let direct = names(&detect_projects(&root, 1).expect("detect direct"));
        let via_dotdot = names(&detect_projects(&indirect, 1).expect("detect via .."));
        assert_eq!(direct, via_dotdot);
        assert!(direct.contains(&"project-a".to_string()), "{direct:?}");
    }

    /// Detected paths are stored canonically and absolutely — `scan.rs` re-checks
    /// them against the root, which only works if they are comparable.
    #[test]
    fn detected_paths_are_absolute_and_inside_the_root() {
        let tmp = TmpDir::new("detect-abs");
        let root = tmp.dir("root");
        tmp.dir("root/project-a");
        let root_c = std::fs::canonicalize(&root).expect("canonicalize root");

        for p in detect_projects(&root, 1).expect("detect") {
            let path = Path::new(&p.abs_path);
            assert!(path.is_absolute(), "{:?} is not absolute", p.abs_path);
            assert!(!p.abs_path.contains(".."), "{:?} kept a .. component", p.abs_path);
            let resolved = std::fs::canonicalize(path).expect("stored path should resolve");
            assert!(
                crate::paths::is_within(&root_c, &resolved),
                "{:?} resolved outside the root",
                p.abs_path
            );
        }
    }

    /// The tree sample is model-prompt input, so an escaping entry is flagged
    /// rather than listed with the outside folder's contents.
    #[test]
    fn file_tree_sample_does_not_list_through_an_escaping_link() {
        let tmp = TmpDir::new("tree-escape");
        let project = tmp.dir("project");
        tmp.file("project/main.rs", "fn main() {}");
        tmp.dir("outside");
        tmp.file("outside/secret.txt", "sensitive");

        if symlink_dir(&tmp.path().join("outside"), &project.join("linked")).is_none() {
            eprintln!("skipping: platform refused to create a directory symlink");
            return;
        }

        let tree = file_tree_sample(&project, 120);
        assert!(tree.contains("main.rs"), "real file missing from tree: {tree}");
        assert!(!tree.contains("secret.txt"), "listed through an escaping link: {tree}");
    }
}
