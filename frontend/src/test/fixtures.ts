// One data set wide enough to drive every screen down its interesting
// branches: a critical project, a suggested-only one, a clean one, one never
// analyzed and one unreadable. Severity assertions depend on that spread, so
// keep the mix when adding rows.

import type {
  DashboardData,
  Finding,
  Idea,
  Profile,
  PortfolioReport,
  Project,
  ProjectReport,
  RunStatus,
  ScanDiff,
  ScanRow,
  AppSettings,
  ModelStatus,
} from "../lib/types";
import { AXES, DEFAULT_FLAGS } from "../lib/types";

const NOW = 1_780_000_000;

export const settings: AppSettings = {
  onboarded: true,
  axes_enabled: [...AXES],
  offline_mode: false,
  theme: "dark",
  density: "comfortable",
  scan_depth: 1,
  model: "gemma3:4b",
  engine_url: "http://127.0.0.1:11434",
  results_path: "/home/dev/.local/share/codescry",
  last_seen_version: "0.1.0",
  flags: { ...DEFAULT_FLAGS },
};

export const modelReady: ModelStatus = {
  engine_reachable: true,
  engine_version: "0.5.4",
  model: "gemma3:4b",
  installed: true,
  size_bytes: 3_300_000_000,
  state: "ready",
};

function project(over: Partial<Project> & Pick<Project, "id" | "name">): Project {
  return {
    abs_path: `/home/dev/projects/${over.name}`,
    detected_type_id: "node",
    type_display: "Node",
    detected_tech: ["react 19", "vite 8", "typescript 5.9"],
    health_score: null,
    last_analyzed_at: null,
    status: "detected",
    root_id: 1,
    open_critical: 0,
    open_suggested: 0,
    open_optional: 0,
    ...over,
  };
}

export const projects: Project[] = [
  project({
    id: 1,
    name: "orbit-api",
    health_score: 34,
    last_analyzed_at: NOW - 3600,
    status: "analyzed",
    open_critical: 3,
    open_suggested: 2,
    open_optional: 1,
  }),
  project({
    id: 2,
    name: "pixel-forge",
    detected_type_id: "rust",
    type_display: "Rust",
    detected_tech: ["axum 0.8"],
    health_score: 62,
    last_analyzed_at: NOW - 86_400,
    status: "analyzed",
    open_suggested: 4,
    open_optional: 2,
  }),
  project({
    id: 3,
    name: "tidy-notes",
    health_score: 91,
    last_analyzed_at: NOW - 172_800,
    status: "analyzed",
  }),
  project({ id: 4, name: "sketchpad", status: "detected" }),
  project({ id: 5, name: "vault-archive", status: "unreadable" }),
];

function finding(over: Partial<Finding> & Pick<Finding, "id" | "axis" | "severity" | "title">): Finding {
  return {
    fingerprint: `fp-${over.id}`,
    scan_id: 9,
    project_id: 1,
    explanation: "The model found no evidence of this in the repository.",
    recommendation: "Add it, then re-run this axis.",
    file_refs: ["package.json"],
    finding_type: "generic",
    primary_target: "repo",
    axis_payload: null,
    user_state: "open",
    reopened: false,
    resolved_at: null,
    snoozed_until: null,
    open_scans: 2,
    ...over,
  };
}

export const report: ProjectReport = {
  project: projects[0],
  previous_health: 41,
  screenshot: null,
  dependency_checks: [
    {
      project_id: 1,
      ecosystem: "npm",
      name: "react",
      installed_version: "17.0.2",
      latest_version: "19.2.0",
      gap: "major",
      gap_count: 2,
      severity: "critical",
      checked_at: NOW - 3600,
      source: "registry",
    },
    {
      project_id: 1,
      ecosystem: "npm",
      name: "vite",
      installed_version: "8.0.1",
      latest_version: "8.0.4",
      gap: "patch",
      gap_count: 3,
      severity: "optional",
      checked_at: NOW - 3600,
      source: "registry",
    },
  ],
  axes: [
    {
      axis: "missing",
      status: "complete",
      error: null,
      finished_at: NOW - 3600,
      scan_id: 9,
      payload: { present: ["README.md", "LICENSE"] },
      findings: [
        finding({ id: 11, axis: "missing", severity: "critical", title: "No test suite" }),
        finding({ id: 12, axis: "missing", severity: "suggested", title: "No CI workflow", user_state: "snoozed" }),
      ],
    },
    {
      axis: "feature",
      status: "complete",
      error: null,
      finished_at: NOW - 3600,
      scan_id: 9,
      payload: {},
      findings: [finding({ id: 13, axis: "feature", severity: "optional", title: "Add a health endpoint" })],
    },
    {
      axis: "outdated",
      status: "complete",
      error: null,
      finished_at: NOW - 3600,
      scan_id: 9,
      payload: { source: "registry" },
      findings: [finding({ id: 14, axis: "outdated", severity: "critical", title: "react is 2 majors behind" })],
    },
    {
      axis: "ui",
      status: "not_run",
      error: null,
      finished_at: null,
      scan_id: null,
      payload: null,
      findings: [],
    },
    {
      axis: "bloat",
      status: "failed",
      error: "The model returned malformed JSON twice.",
      finished_at: NOW - 3600,
      scan_id: 9,
      payload: null,
      findings: [],
    },
  ],
};

export const dashboard: DashboardData = {
  root: { id: 1, abs_path: "/home/dev/projects", scan_depth: 1, added_at: NOW - 900_000, reachable: true },
  projects,
  avg_health: 62,
  avg_health_delta: 4,
  open_criticals: 3,
  criticals_projects: 1,
  resolved_7d: 6,
  last_full_scan_at: NOW - 3600,
  analyzed_count: 3,
  needs_attention: [
    {
      rank: 1,
      severity: "critical",
      title: "No test suite",
      recommendation: "Add one.",
      project_id: 1,
      project_name: "orbit-api",
      axis: "missing",
      finding_id: 11,
      occurrences: 2,
    },
    {
      rank: 2,
      severity: "suggested",
      title: "No CI workflow",
      recommendation: "Add one.",
      project_id: 2,
      project_name: "pixel-forge",
      axis: "missing",
      finding_id: 12,
      occurrences: 1,
    },
  ],
};

export const portfolio: PortfolioReport = {
  analyzed: 3,
  total: 5,
  avg_health: 62,
  total_criticals: 3,
  most_common: { title: "No test suite", count: 2, axis: "missing" },
  scope_note: "All projects · all axes",
  last_run_at: NOW - 3600,
  axes_in_last_run: [...AXES],
  priority: [
    ...dashboard.needs_attention,
    {
      rank: 3,
      severity: "suggested",
      title: "react 17 → 19",
      recommendation: "Upgrade and run the tests.",
      project_id: 1,
      project_name: "orbit-api",
      axis: "outdated",
      finding_id: 13,
      occurrences: 1,
    },
  ],
  heatmap: [
    {
      project_id: 1,
      project_name: "orbit-api",
      health_score: 34,
      cells: [
        { axis: "missing", state: "critical", count: 3 },
        { axis: "feature", state: "optional", count: 1 },
        { axis: "outdated", state: "critical", count: 2 },
        { axis: "ui", state: "not_run", count: 0 },
        { axis: "bloat", state: "error", count: 0 },
      ],
    },
    {
      project_id: 2,
      project_name: "pixel-forge",
      health_score: 62,
      cells: [
        { axis: "missing", state: "suggested", count: 4 },
        { axis: "feature", state: "clean", count: 0 },
        { axis: "outdated", state: "optional", count: 2 },
        { axis: "ui", state: "not_run", count: 0 },
        { axis: "bloat", state: "clean", count: 0 },
      ],
    },
  ],
};

export const runIdle: RunStatus = {
  active: false,
  paused: false,
  run_label: "",
  axes: [],
  total_projects: 0,
  done_projects: 0,
  failed_projects: 0,
  skipped_projects: 0,
  started_at: 0,
  paused_secs: 0,
  paused_since: null,
  ended_at: null,
  current_project_id: null,
  current_project_name: null,
  current_axis: null,
  queue: [],
  log_tail: [],
  finished: false,
  outcome: null,
};

export const runActive: RunStatus = {
  active: true,
  paused: false,
  run_label: "All projects · all axes",
  axes: [...AXES],
  total_projects: 4,
  done_projects: 1,
  failed_projects: 0,
  skipped_projects: 0,
  started_at: Math.floor(Date.now() / 1000) - 120,
  paused_secs: 0,
  paused_since: null,
  ended_at: null,
  current_project_id: 2,
  current_project_name: "pixel-forge",
  current_axis: "outdated",
  queue: [
    { project_id: 1, name: "orbit-api", state: "done", health_score: 34, health_delta: -7, axes_done: [...AXES] },
    { project_id: 2, name: "pixel-forge", state: "running", health_score: null, health_delta: null, axes_done: ["missing", "feature"] },
    { project_id: 3, name: "tidy-notes", state: "queued", health_score: null, health_delta: null, axes_done: [] },
    { project_id: 4, name: "sketchpad", state: "failed", health_score: null, health_delta: null, axes_done: [] },
  ],
  log_tail: ["reading manifest…", "prompting model…", "parsing response…"],
  finished: false,
  outcome: null,
};

export const scans: ScanRow[] = [
  {
    id: 9, project_id: 1, scope: "all", axes_run: [...AXES], started_at: NOW - 3900,
    finished_at: NOW - 3600, status: "complete", health_score_at_scan: 34,
    run_mode_label: "All axes", critical: 3, suggested: 2, optional: 1,
  },
  {
    id: 8, project_id: 1, scope: "all", axes_run: [...AXES], started_at: NOW - 90_000,
    finished_at: NOW - 89_700, status: "complete", health_score_at_scan: 41,
    run_mode_label: "All axes", critical: 2, suggested: 3, optional: 1,
  },
];

export const scanDiff: ScanDiff = {
  resolved: [{ fingerprint: "fp-90", title: "Missing README", axis: "missing", severity: "suggested", open_scans: 0 }],
  new_items: [{ fingerprint: "fp-11", title: "No test suite", axis: "missing", severity: "critical", open_scans: 1 }],
  persisting: [{ fingerprint: "fp-13", title: "Add a health endpoint", axis: "feature", severity: "optional", open_scans: 4 }],
};

export const profile: Profile = {
  skills: [
    { name: "TypeScript", proficiency: "expert" },
    { name: "Rust", proficiency: "beginner" },
  ],
  interests: ["self-hosting", "data viz"],
  tools_hardware: ["Raspberry Pi", "NAS"],
  goals: ["Build a portfolio piece"],
  goals_freeform: "Something I would actually run at home.",
  time_per_week: 8,
  domains: ["Automation", "Home lab"],
  completeness: 84,
  updated_at: NOW - 7200,
  last_step: 5,
};

export const ideas: Idea[] = [
  {
    id: "idea-1",
    title: "Pi-hosted backup warden",
    pitch: "Watches your NAS shares and nags you when a snapshot is stale.",
    category: "Home lab",
    effort: "S",
    impact: "high",
    tools_used: ["Raspberry Pi", "NAS"],
    is_favorite: true,
    generated_at: NOW - 7200,
    generation_batch_id: "batch-1",
  },
  {
    id: "idea-2",
    title: "Chore router",
    pitch: "Turns a shared calendar into per-person task queues.",
    category: "Automation",
    effort: "M",
    impact: "med",
    tools_used: ["TypeScript"],
    is_favorite: false,
    generated_at: NOW - 7200,
    generation_batch_id: "batch-1",
  },
  {
    id: "idea-3",
    title: "Rust log tailer",
    pitch: "A tiny TUI that follows several rotating logs at once.",
    category: "Home lab",
    effort: "L",
    impact: "low",
    tools_used: ["Rust"],
    is_favorite: false,
    generated_at: NOW - 7200,
    generation_batch_id: "batch-1",
  },
];
