//! Shared serde types crossing the Tauri IPC boundary.
//! Mirrors the conceptual data model in handoff/Codescry-Spec-v1.0.md §6.

use serde::{Deserialize, Serialize};

pub const AXES: [&str; 5] = ["missing", "feature", "outdated", "ui", "bloat"];

pub fn now_epoch() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

/// A run the in-app update interrupted, kept across the restart so it can be
/// offered again (features.md §13). Written right before an update is
/// downloaded — with no projects when nothing was running, so the next launch
/// can still say that the update went in.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PendingRun {
    /// Projects the run had not finished. A resumed run scans them in the
    /// usual project order.
    pub project_ids: Vec<i64>,
    pub axes: Vec<String>,
    /// The version that was running when the update started.
    pub from_version: String,
    pub saved_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Project {
    pub id: i64,
    pub name: String,
    pub abs_path: String,
    pub detected_type_id: String,
    pub type_display: String,
    pub detected_tech: Vec<String>,
    pub health_score: Option<i64>,
    pub last_analyzed_at: Option<i64>,
    pub status: String, // detected | analyzing | analyzed | unreadable
    pub root_id: i64,
    pub open_critical: i64,
    pub open_suggested: i64,
    pub open_optional: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RootInfo {
    pub id: i64,
    pub abs_path: String,
    pub scan_depth: i64,
    pub added_at: i64,
    pub reachable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Finding {
    pub id: i64,
    pub fingerprint: String,
    pub scan_id: i64,
    pub project_id: i64,
    pub axis: String,
    pub severity: String, // critical | suggested | optional
    pub title: String,
    pub explanation: String,
    pub recommendation: String,
    pub file_refs: Vec<String>,
    pub finding_type: String,
    pub primary_target: String,
    pub axis_payload: Option<serde_json::Value>,
    pub user_state: String, // open | resolved | snoozed
    pub reopened: bool,
    pub resolved_at: Option<i64>,
    pub snoozed_until: Option<i64>,
    pub open_scans: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AxisResult {
    pub axis: String,
    pub status: String, // complete | failed | not_run
    pub error: Option<String>,
    pub finished_at: Option<i64>,
    pub scan_id: Option<i64>,
    pub payload: Option<serde_json::Value>,
    pub findings: Vec<Finding>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectReport {
    pub project: Project,
    pub axes: Vec<AxisResult>,
    pub dependency_checks: Vec<DependencyCheck>,
    pub screenshot: Option<Screenshot>,
    pub previous_health: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyCheck {
    pub project_id: i64,
    pub ecosystem: String, // npm | pypi | nuget
    pub name: String,
    pub installed_version: String,
    pub latest_version: Option<String>,
    pub gap: Option<String>, // major | minor | patch | current
    pub gap_count: i64,
    pub severity: Option<String>,
    pub checked_at: i64,
    pub source: String, // registry | offline | unknown
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Screenshot {
    pub id: i64,
    pub project_id: i64,
    pub image_ref: String,
    pub attached_at: i64,
    pub critique_payload: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanRow {
    pub id: i64,
    pub project_id: i64,
    pub scope: String,
    pub axes_run: Vec<String>,
    pub started_at: i64,
    pub finished_at: Option<i64>,
    pub status: String, // running | complete | partial | failed | canceled
    pub health_score_at_scan: Option<i64>,
    pub run_mode_label: String,
    pub critical: i64,
    pub suggested: i64,
    pub optional: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Profile {
    #[serde(default)]
    pub skills: Vec<SkillEntry>,
    #[serde(default)]
    pub interests: Vec<String>,
    #[serde(default)]
    pub tools_hardware: Vec<String>,
    #[serde(default)]
    pub goals: Vec<String>,
    #[serde(default)]
    pub goals_freeform: String,
    #[serde(default)]
    pub time_per_week: i64,
    #[serde(default)]
    pub domains: Vec<String>,
    #[serde(default)]
    pub completeness: i64,
    #[serde(default)]
    pub updated_at: i64,
    #[serde(default)]
    pub last_step: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SkillEntry {
    pub name: String,
    pub proficiency: String, // beginner | comfortable | expert
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Idea {
    pub id: String,
    pub title: String,
    pub pitch: String,
    pub category: String,
    pub effort: String, // S | M | L
    pub impact: String, // low | med | high
    pub tools_used: Vec<String>,
    pub is_favorite: bool,
    pub generated_at: i64,
    pub generation_batch_id: String,
}

/// Local-only feature flags gating Post-MVP surfaces (spec Post-MVP P2/P3).
/// Persisted inside `AppSettings` and read at startup — there is no remote
/// flag service; the only source of truth is this machine's settings row.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct FeatureFlags {
    /// P2 — more than one project root folder.
    #[serde(default)]
    pub multi_root: bool,
    /// P3 — opportunistic UI auto-capture for runnable web projects.
    #[serde(default)]
    pub auto_capture: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub onboarded: bool,
    pub axes_enabled: Vec<String>,
    pub offline_mode: bool,
    pub theme: String,   // dark | light | system
    pub density: String, // compact | comfortable
    pub scan_depth: i64,
    pub model: String,
    pub engine_url: String,
    pub results_path: String,
    /// Last app version whose release notes were shown ("What's new" modal).
    /// `serde(default)` so settings written by older builds still load.
    #[serde(default)]
    pub last_seen_version: String,
    /// Post-MVP surfaces the user has opted into on this machine.
    /// `serde(default)` so settings written by older builds still load.
    #[serde(default)]
    pub flags: FeatureFlags,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            onboarded: false,
            axes_enabled: AXES.iter().map(|s| s.to_string()).collect(),
            offline_mode: false,
            theme: "dark".into(),
            density: "comfortable".into(),
            scan_depth: 1,
            model: "gemma3:4b".into(),
            engine_url: "http://127.0.0.1:11434".into(),
            results_path: String::new(),
            last_seen_version: String::new(),
            flags: FeatureFlags::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelStatus {
    pub engine_reachable: bool,
    pub engine_version: Option<String>,
    pub model: String,
    pub installed: bool,
    pub size_bytes: Option<i64>,
    /// ready | engine_missing | not_installed
    pub state: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelInfo {
    pub name: String,
    pub size_bytes: Option<i64>,
    pub installed: bool,
    pub vision: bool,
    pub description: String,
    pub ram_gb: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PriorityItem {
    pub rank: i64,
    pub severity: String,
    pub title: String,
    pub recommendation: String,
    pub project_id: i64,
    pub project_name: String,
    pub axis: String,
    pub finding_id: i64,
    pub occurrences: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PortfolioReport {
    pub analyzed: i64,
    pub total: i64,
    pub avg_health: Option<i64>,
    pub total_criticals: i64,
    pub most_common: Option<MostCommon>,
    pub scope_note: String,
    pub last_run_at: Option<i64>,
    pub heatmap: Vec<HeatmapRow>,
    pub axes_in_last_run: Vec<String>,
    pub priority: Vec<PriorityItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MostCommon {
    pub title: String,
    pub count: i64,
    pub axis: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HeatmapRow {
    pub project_id: i64,
    pub project_name: String,
    pub health_score: Option<i64>,
    /// axis -> (worst severity or "clean" | "not_run" | "error", open finding count)
    pub cells: Vec<HeatCell>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HeatCell {
    pub axis: String,
    pub state: String, // critical | suggested | optional | clean | not_run | error
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanDiff {
    pub resolved: Vec<DiffItem>,
    pub new_items: Vec<DiffItem>,
    pub persisting: Vec<DiffItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiffItem {
    pub fingerprint: String,
    pub title: String,
    pub axis: String,
    pub severity: String,
    pub open_scans: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DashboardData {
    pub root: Option<RootInfo>,
    pub projects: Vec<Project>,
    pub avg_health: Option<i64>,
    pub avg_health_delta: Option<i64>,
    pub open_criticals: i64,
    pub criticals_projects: i64,
    pub resolved_7d: i64,
    pub last_full_scan_at: Option<i64>,
    pub needs_attention: Vec<PriorityItem>,
    pub analyzed_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct RunStatus {
    pub active: bool,
    pub paused: bool,
    pub run_label: String,
    pub axes: Vec<String>,
    pub total_projects: i64,
    pub done_projects: i64,
    pub failed_projects: i64,
    /// Projects the user skipped (queued or in flight). They count as handled
    /// for the "Project N of M" position but not as done.
    pub skipped_projects: i64,
    pub started_at: i64,
    /// Seconds spent paused so far in this run, closed pauses only. The elapsed
    /// timer and the ETA subtract it.
    pub paused_secs: i64,
    /// When the pause that is still open began; `None` while running.
    pub paused_since: Option<i64>,
    /// When the run ended; freezes the elapsed timer on the finished screen.
    pub ended_at: Option<i64>,
    pub current_project_id: Option<i64>,
    pub current_project_name: Option<String>,
    pub current_axis: Option<String>,
    pub queue: Vec<QueueEntry>,
    pub log_tail: Vec<String>,
    pub finished: bool,
    pub outcome: Option<String>, // complete | canceled | failed
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QueueEntry {
    pub project_id: i64,
    pub name: String,
    pub state: String, // queued | running | done | failed | skipped
    pub health_score: Option<i64>,
    pub health_delta: Option<i64>,
    pub axes_done: Vec<String>,
}
