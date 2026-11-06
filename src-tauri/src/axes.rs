//! The five analysis axes (spec F4, §5.4, §7). Deterministic facts are measured
//! in Rust; the on-device model grades and explains. Model output is always
//! schema-constrained — raw prose never reaches the UI.

use crate::detect;
use crate::model::{findings_schema, parse_findings, Engine, ModelFinding};
use crate::paths;
use crate::registry;
use crate::retrieve::{self, CodeIndex};
use crate::types::{now_epoch, DependencyCheck};
use base64::Engine as _;
use serde_json::{json, Value};
use std::path::Path;

const MODEL_TIMEOUT_SECS: u64 = 300;

pub struct AxisOutcome {
    pub findings: Vec<ModelFinding>,
    pub payload: Option<Value>,
    pub dependency_checks: Option<Vec<DependencyCheck>>,
}

pub struct AxisCtx<'a> {
    pub engine: &'a Engine,
    pub model: String,
    pub offline: bool,
    pub http: &'a reqwest::Client,
    /// App-data results dir. The UI axis reads an attached screenshot from here
    /// and nowhere else — see [`analyze_ui`].
    pub results_dir: &'a Path,
    /// This project's source index, built once per project per run. The
    /// model-graded axes pull their source excerpts from it.
    pub code: &'a CodeIndex,
}

type LogFn<'a> = &'a (dyn Fn(&str) + Send + Sync);

fn read_capped(path: &Path, cap: usize) -> String {
    std::fs::read_to_string(path)
        .map(|s| s.chars().take(cap).collect())
        .unwrap_or_default()
}

/// Prompt context for one model-graded axis: the project overview plus the
/// source excerpts that best match `query`. Also returns the files those
/// excerpts came from, which the axis stores in its payload as a record of what
/// the model actually read.
fn project_context(
    code: &CodeIndex,
    dir: &Path,
    type_id: &str,
    query: &str,
    log: LogFn<'_>,
) -> (String, Vec<String>) {
    let excerpts = code.excerpts(query);
    let files = retrieve::excerpt_files(&excerpts);
    if !excerpts.is_empty() {
        log(&format!("reading {} source excerpts from {} files", excerpts.len(), files.len()));
    }
    let context = format!(
        "{}\n\n{}",
        project_overview(dir, type_id),
        retrieve::render_excerpts(&excerpts)
    );
    (context, files)
}

fn project_overview(dir: &Path, type_id: &str) -> String {
    let tree = detect::file_tree_sample(dir, 120);
    let readme = ["README.md", "README", "readme.md"]
        .iter()
        .map(|f| read_capped(&dir.join(f), 2000))
        .find(|s| !s.is_empty())
        .unwrap_or_default();
    let manifest_file = match type_id {
        "node" => "package.json",
        "python" => "pyproject.toml",
        "rust" => "Cargo.toml",
        "go" => "go.mod",
        _ => "",
    };
    let manifest = if manifest_file.is_empty() {
        String::new()
    } else {
        read_capped(&dir.join(manifest_file), 2000)
    };
    format!(
        "Project type: {type_id}\n\nFile tree (2 levels):\n{tree}\n\nREADME (truncated):\n{readme}\n\nManifest ({manifest_file}, truncated):\n{manifest}"
    )
}

// ---------- Axis 1: Missing pieces ----------

pub async fn analyze_missing(
    ctx: &AxisCtx<'_>,
    dir: &Path,
    type_id: &str,
    log: LogFn<'_>,
) -> Result<AxisOutcome, String> {
    log("checking expected artifacts for this project type");
    let profile = detect::profile_for(type_id);
    let mut findings = Vec::new();
    let mut present = Vec::new();
    for (artifact_id, label, severity) in profile.expected_artifacts {
        if detect::artifact_present(dir, artifact_id) {
            present.push(label.to_string());
        } else {
            let (explanation, recommendation) = match *artifact_id {
                "readme" => (
                    "No README found — a project without one is opaque to future-you.".to_string(),
                    "Add a README.md covering what it is, how to run it, and its status.".to_string(),
                ),
                "license" => (
                    "No LICENSE file — reuse and publication rights are undefined.".to_string(),
                    "Add a LICENSE — MIT fits most personal repos.".to_string(),
                ),
                "gitignore" => (
                    "No .gitignore — build artifacts and secrets can slip into commits.".to_string(),
                    "Add a .gitignore for this stack (dependencies, build output, .env).".to_string(),
                ),
                "tests" => (
                    "Zero test files detected anywhere in the project.".to_string(),
                    "Add a test runner and cover the core flow first.".to_string(),
                ),
                "ci" => (
                    "No CI workflow found — nothing runs your checks on push.".to_string(),
                    "Add .github/workflows/ci.yml running tests on every push.".to_string(),
                ),
                _ => (format!("{label} is missing."), format!("Add {label}.")),
            };
            findings.push(ModelFinding {
                severity: severity.to_string(),
                title: format!("Missing {label}"),
                explanation,
                recommendation,
                file_refs: vec![],
                finding_type: format!("missing-{artifact_id}"),
                primary_target: artifact_id.to_string(),
            });
        }
    }
    // Model pass for type-specific gaps beyond artifact presence (error
    // handling, env examples, docs) — merged, best-effort.
    log("model reviewing structure for deeper gaps");
    let (context, mut read_files) = project_context(ctx.code, dir, type_id, retrieve::MISSING_QUERY, log);
    let prompt = format!(
        "You are Codescry, a code auditor. Identify up to 3 MISSING PIECES in this project beyond these already-checked artifacts ({}). Focus on things expected for its type that are absent: error handling around external calls, .env.example, input validation, docs, lockfile. Only report absences you can infer from the context. finding_type must be a short kebab-case slug starting with 'missing-'. primary_target is the missing thing's canonical name.\n\n{}",
        profile
            .expected_artifacts
            .iter()
            .map(|(_, l, _)| *l)
            .collect::<Vec<_>>()
            .join(", "),
        context
    );
    let reply = ctx
        .engine
        .generate_structured(&ctx.model, &prompt, &findings_schema(), &[], MODEL_TIMEOUT_SECS)
        .await;
    if let Ok(v) = reply {
        if let Ok(extra) = parse_findings(&v) {
            for f in extra.into_iter().take(3) {
                if !findings.iter().any(|x| x.primary_target == f.primary_target) {
                    findings.push(f);
                }
            }
        }
    } else {
        read_files.clear(); // the model never answered, so it read nothing
    }
    Ok(AxisOutcome {
        findings,
        payload: Some(json!({ "present": present, "source_files_read": read_files })),
        dependency_checks: None,
    })
}

// ---------- Axis 2: Feature suggestions ----------

pub async fn analyze_features(
    ctx: &AxisCtx<'_>,
    dir: &Path,
    type_id: &str,
    log: LogFn<'_>,
) -> Result<AxisOutcome, String> {
    log("model inferring fitting feature additions");
    let (context, read_files) = project_context(ctx.code, dir, type_id, retrieve::FEATURE_QUERY, log);
    let prompt = format!(
        "You are Codescry, a code auditor. Suggest 2-4 FEATURES that would fit what this project actually is — concrete additions with a rationale and an effort hint (mention effort S/M/L inside the explanation). Skew severity toward 'suggested' and 'optional'; use 'critical' only if the project is unusable without it. finding_type must be a short kebab-case slug starting with 'feature-'. primary_target is the feature's short name.\n\n{}",
        context
    );
    let v = ctx
        .engine
        .generate_structured(&ctx.model, &prompt, &findings_schema(), &[], MODEL_TIMEOUT_SECS)
        .await?;
    let findings = parse_findings(&v)?;
    Ok(AxisOutcome {
        findings,
        payload: Some(json!({ "source_files_read": read_files })),
        dependency_checks: None,
    })
}

// ---------- Axis 3: Outdated tech (deterministic + optional narration) ----------

pub async fn analyze_outdated(
    ctx: &AxisCtx<'_>,
    dir: &Path,
    project_id: i64,
    log: LogFn<'_>,
) -> Result<AxisOutcome, String> {
    log("reading dependency manifests");
    let deps = registry::parse_manifests(dir);
    if deps.is_empty() {
        // Unsupported ecosystem — skip the axis cleanly (spec Decision 3).
        return Ok(AxisOutcome {
            findings: vec![],
            payload: Some(json!({ "skipped": true, "reason": "no supported dependency manifest (npm / PyPI / NuGet)" })),
            dependency_checks: Some(vec![]),
        });
    }
    let now = now_epoch();
    let mut checks: Vec<DependencyCheck> = Vec::new();
    let mut findings: Vec<ModelFinding> = Vec::new();

    if ctx.offline {
        log("offline — latest-version data unavailable");
        for d in &deps {
            checks.push(DependencyCheck {
                project_id,
                ecosystem: d.ecosystem.into(),
                name: d.name.clone(),
                installed_version: d.installed.clone(),
                latest_version: None,
                gap: None,
                gap_count: 0,
                severity: None,
                checked_at: now,
                source: "offline".into(),
            });
        }
        return Ok(AxisOutcome {
            findings,
            payload: Some(json!({ "source": "offline", "checked": deps.len() })),
            dependency_checks: Some(checks),
        });
    }

    log(&format!("checking registries for {} packages…", deps.len()));
    let lookups = deps.iter().map(|d| async {
        let latest = registry::latest_version(ctx.http, d.ecosystem, &d.name).await;
        (d.clone(), latest)
    });
    let results = futures_util::future::join_all(lookups).await;
    let mut reached_any = false;
    for (dep, latest) in results {
        match latest {
            Some(latest_v) => {
                reached_any = true;
                let (gap, count) = registry::version_gap(&dep.installed, &latest_v);
                let severity = registry::gap_severity(&gap, count);
                if gap == "major" {
                    log(&format!("{} {} → {} ({} major behind)", dep.name, dep.installed, latest_v, count));
                }
                if let Some(sev) = &severity {
                    let gap_label = if count > 1 { format!("{gap} ×{count}") } else { gap.clone() };
                    findings.push(ModelFinding {
                        severity: sev.clone(),
                        title: format!("{} {} → {}", dep.name, dep.installed, latest_v),
                        explanation: format!(
                            "{} is {} behind the latest {} release ({}).",
                            dep.name, gap_label, dep.ecosystem, latest_v
                        ),
                        recommendation: format!(
                            "Upgrade {} from {} to {} and run the test suite.",
                            dep.name, dep.installed, latest_v
                        ),
                        file_refs: vec![],
                        finding_type: "outdated-dependency".into(),
                        primary_target: dep.name.clone(),
                    });
                }
                checks.push(DependencyCheck {
                    project_id,
                    ecosystem: dep.ecosystem.into(),
                    name: dep.name,
                    installed_version: dep.installed,
                    latest_version: Some(latest_v),
                    gap: Some(gap),
                    gap_count: count,
                    severity,
                    checked_at: now,
                    source: "registry".into(),
                });
            }
            None => {
                checks.push(DependencyCheck {
                    project_id,
                    ecosystem: dep.ecosystem.into(),
                    name: dep.name,
                    installed_version: dep.installed,
                    latest_version: None,
                    gap: None,
                    gap_count: 0,
                    severity: None,
                    checked_at: now,
                    source: "unknown".into(),
                });
            }
        }
    }
    let source = if reached_any { "registry" } else { "offline" };
    if !reached_any {
        log("registries unreachable — treating as offline");
        for c in &mut checks {
            c.source = "offline".into();
        }
        findings.clear();
    }
    Ok(AxisOutcome {
        findings,
        payload: Some(json!({ "source": source, "checked": checks.len(), "checked_at": now })),
        dependency_checks: Some(checks),
    })
}

// ---------- Axis 4: UI assessment (screenshot required) ----------

pub async fn analyze_ui(
    ctx: &AxisCtx<'_>,
    screenshot_path: Option<&str>,
    log: LogFn<'_>,
) -> Result<AxisOutcome, String> {
    let Some(path) = screenshot_path else {
        // No visual — axis completes into its attach-a-screenshot empty state.
        return Ok(AxisOutcome {
            findings: vec![],
            payload: Some(json!({ "needs_screenshot": true })),
            dependency_checks: None,
        });
    };
    log("assessing layout, spacing, contrast, modernity…");
    // `attach_screenshot` only ever stores paths inside the results dir; this
    // re-checks the stored value rather than trusting the DB row, so a tampered
    // `image_ref` cannot turn the UI axis into an arbitrary file read.
    let root = paths::canonical(ctx.results_dir)
        .map_err(|e| format!("couldn't read that image: {e}"))?;
    let file = paths::resolve_within(&root, Path::new(path))
        .map_err(|_| "couldn't read that image — re-attach the screenshot".to_string())?;
    let bytes = std::fs::read(&file).map_err(|e| format!("couldn't read that image: {e}"))?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
    let schema = json!({
        "type": "object",
        "properties": {
            "verdict": { "type": "string", "enum": ["modern", "acceptable", "dated"] },
            "summary": { "type": "string" },
            "aspects": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "aspect": { "type": "string", "enum": ["modernity", "layout", "spacing", "contrast", "typography"] },
                        "note": { "type": "string" },
                        "severity": { "type": "string", "enum": ["critical", "suggested", "optional", "good"] }
                    },
                    "required": ["aspect", "note", "severity"]
                }
            },
            "findings": findings_schema()["properties"]["findings"]
        },
        "required": ["verdict", "summary", "aspects", "findings"]
    });
    let prompt = "You are Codescry, a UI critic. This screenshot is from the user's own app. Critique its modernity, layout, spacing, contrast and typography. Return a verdict, a one-paragraph summary, per-aspect notes, and 1-4 findings for concrete problems (finding_type: short kebab-case slug starting with 'ui-'; primary_target: the aspect or element).";
    let v = ctx
        .engine
        .generate_structured(&ctx.model, prompt, &schema, &[b64], MODEL_TIMEOUT_SECS)
        .await?;
    let findings = parse_findings(&v).unwrap_or_default();
    Ok(AxisOutcome {
        findings,
        payload: Some(json!({
            "verdict": v.get("verdict"),
            "summary": v.get("summary"),
            "aspects": v.get("aspects"),
            "screenshot": path,
        })),
        dependency_checks: None,
    })
}

// ---------- Axis 5: Bloat (measured sizes + model classification) ----------

/// Sums file sizes below `path`, staying inside `base` (the canonical project
/// root). A symlinked directory pointing out of the project is not counted —
/// its size is not the project's, and following it would walk the wider disk.
fn dir_size(base: &Path, path: &Path, depth: u32) -> u64 {
    if depth == 0 {
        return 0;
    }
    let mut total = 0u64;
    if let Ok(rd) = std::fs::read_dir(path) {
        for entry in rd.flatten() {
            let Some(p) = paths::resolve_child(base, &entry.path()) else {
                continue;
            };
            if let Ok(meta) = std::fs::symlink_metadata(&p) {
                if meta.is_file() {
                    total += meta.len();
                } else if meta.is_dir() {
                    total += dir_size(base, &p, depth - 1);
                }
            }
        }
    }
    total
}

fn human_size(bytes: u64) -> String {
    if bytes >= 1_000_000_000 {
        format!("{:.1} GB", bytes as f64 / 1e9)
    } else if bytes >= 1_000_000 {
        format!("{} MB", bytes / 1_000_000)
    } else {
        format!("{} KB", bytes.max(1000) / 1000)
    }
}

/// Does any source file reference this dependency? Cheap grep over src files.
///
/// This one actually reads file contents, so the containment guard matters most
/// here: without it a symlink inside the project would let the grep read source
/// anywhere on disk.
fn dep_referenced(dir: &Path, dep: &str) -> bool {
    fn walk(base: &Path, dir: &Path, dep: &str, depth: u32, checked: &mut u32) -> bool {
        if depth == 0 || *checked > 400 {
            return false;
        }
        if let Ok(rd) = std::fs::read_dir(dir) {
            for entry in rd.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if name.starts_with('.') || name == "node_modules" || name == "target" || name == "dist" || name == "__pycache__" {
                    continue;
                }
                let Some(p) = paths::resolve_child(base, &entry.path()) else {
                    continue;
                };
                if p.is_dir() {
                    if walk(base, &p, dep, depth - 1, checked) {
                        return true;
                    }
                } else if matches!(
                    p.extension().and_then(|e| e.to_str()),
                    Some("js" | "jsx" | "ts" | "tsx" | "mjs" | "cjs" | "py" | "rs" | "cs" | "go" | "vue" | "svelte")
                ) {
                    *checked += 1;
                    if let Ok(text) = std::fs::read_to_string(&p) {
                        if text.contains(dep) {
                            return true;
                        }
                    }
                }
            }
        }
        false
    }
    let Ok(base) = std::fs::canonicalize(dir) else {
        return false;
    };
    let mut checked = 0;
    walk(&base, &base, dep, 4, &mut checked)
}

pub async fn analyze_bloat(
    ctx: &AxisCtx<'_>,
    dir: &Path,
    type_id: &str,
    log: LogFn<'_>,
) -> Result<AxisOutcome, String> {
    log("measuring large files and directories");
    let mut candidates: Vec<(String, u64, &str)> = Vec::new(); // (path, bytes, kind)
    let base = std::fs::canonicalize(dir).map_err(|e| format!("couldn't read that folder: {e}"))?;
    if let Ok(rd) = std::fs::read_dir(&base) {
        for entry in rd.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name == ".git" {
                continue;
            }
            let Some(p) = paths::resolve_child(&base, &entry.path()) else {
                continue;
            };
            if p.is_dir() {
                let size = dir_size(&base, &p, 6);
                if size > 30_000_000 {
                    candidates.push((name, size, "large-directory"));
                }
            } else if let Ok(meta) = std::fs::symlink_metadata(&p) {
                if meta.len() > 10_000_000 {
                    candidates.push((name, meta.len(), "large-file"));
                }
            }
        }
    }
    // Unused declared dependencies (npm only — reliable import grep).
    let mut unused_deps: Vec<String> = Vec::new();
    if type_id == "node" {
        log("cross-referencing declared dependencies against imports");
        if let Ok(text) = std::fs::read_to_string(dir.join("package.json")) {
            if let Ok(v) = serde_json::from_str::<Value>(&text) {
                if let Some(deps) = v.get("dependencies").and_then(|d| d.as_object()) {
                    for name in deps.keys().take(30) {
                        if !dep_referenced(dir, name) {
                            unused_deps.push(name.clone());
                        }
                    }
                }
            }
        }
    }
    let mut findings: Vec<ModelFinding> = Vec::new();
    for (name, size, kind) in &candidates {
        // node_modules/venvs are normal dev artifacts, not project bloat.
        if ["node_modules", "venv", ".venv", "target"].contains(&name.as_str()) {
            continue;
        }
        findings.push(ModelFinding {
            severity: "optional".into(),
            title: format!("Large {}: /{}", if *kind == "large-directory" { "directory" } else { "file" }, name),
            explanation: format!("/{name} weighs {}. Verify it is still needed.", human_size(*size)),
            recommendation: format!("If unused, delete /{name} to reclaim {}.", human_size(*size)),
            file_refs: vec![name.clone()],
            finding_type: "bloat-large-artifact".into(),
            primary_target: name.clone(),
        });
    }
    if !unused_deps.is_empty() {
        findings.push(ModelFinding {
            severity: "optional".into(),
            title: format!("{} unused dependencies", unused_deps.len()),
            explanation: format!(
                "{} — declared in package.json but imported nowhere in source.",
                unused_deps.join(", ")
            ),
            recommendation: "Remove them from package.json and reinstall.".into(),
            file_refs: vec!["package.json".into()],
            finding_type: "bloat-unused-deps".into(),
            primary_target: "unused-dependencies".into(),
        });
    }
    // Model pass: dead features / removable cruft the heuristics can't see.
    log("model classifying removable features");
    let (context, mut read_files) = project_context(ctx.code, dir, type_id, retrieve::BLOAT_QUERY, log);
    let prompt = format!(
        "You are Codescry, auditing for BLOAT. From this context, identify up to 3 removable things (dead code paths, generated artifacts committed to the repo, duplicated assets, legacy configs). Do NOT invent sizes — omit size claims entirely. Severity is 'optional' unless it actively causes harm. finding_type: short kebab-case slug starting with 'bloat-'. primary_target: the file/folder/feature name.\n\n{}",
        context
    );
    let reply = ctx
        .engine
        .generate_structured(&ctx.model, &prompt, &findings_schema(), &[], MODEL_TIMEOUT_SECS)
        .await;
    if let Ok(v) = reply {
        if let Ok(extra) = parse_findings(&v) {
            for f in extra.into_iter().take(3) {
                if !findings.iter().any(|x| x.primary_target == f.primary_target) {
                    findings.push(f);
                }
            }
        }
    } else {
        read_files.clear(); // the model never answered, so it read nothing
    }
    let reclaimable: u64 = candidates
        .iter()
        .filter(|(n, _, _)| !["node_modules", "venv", ".venv", "target"].contains(&n.as_str()))
        .map(|(_, s, _)| *s)
        .sum();
    Ok(AxisOutcome {
        findings,
        payload: Some(json!({
            "reclaimable_bytes": reclaimable,
            "reclaimable_human": human_size(reclaimable),
            "unused_deps": unused_deps,
            "source_files_read": read_files,
        })),
        dependency_checks: None,
    })
}
