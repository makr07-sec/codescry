// TypeScript mirrors of the Rust IPC types (src-tauri/src/types.rs).

export type Severity = "critical" | "suggested" | "optional";
export type Axis = "missing" | "feature" | "outdated" | "ui" | "bloat";

export const AXES: Axis[] = ["missing", "feature", "outdated", "ui", "bloat"];

export const AXIS_LABELS: Record<Axis, string> = {
  missing: "Missing pieces",
  feature: "Feature suggestions",
  outdated: "Outdated tech",
  ui: "UI assessment",
  bloat: "Bloat",
};

export interface Project {
  id: number;
  name: string;
  abs_path: string;
  detected_type_id: string;
  type_display: string;
  detected_tech: string[];
  health_score: number | null;
  last_analyzed_at: number | null;
  status: "detected" | "analyzing" | "analyzed" | "unreadable";
  root_id: number;
  open_critical: number;
  open_suggested: number;
  open_optional: number;
}

export interface RootInfo {
  id: number;
  abs_path: string;
  scan_depth: number;
  added_at: number;
  reachable: boolean;
}

export interface Finding {
  id: number;
  fingerprint: string;
  scan_id: number;
  project_id: number;
  axis: Axis;
  severity: Severity;
  title: string;
  explanation: string;
  recommendation: string;
  file_refs: string[];
  finding_type: string;
  primary_target: string;
  axis_payload: unknown;
  user_state: "open" | "resolved" | "snoozed";
  reopened: boolean;
  resolved_at: number | null;
  snoozed_until: number | null;
  open_scans: number;
}

export interface AxisResult {
  axis: Axis;
  status: "complete" | "failed" | "not_run";
  error: string | null;
  finished_at: number | null;
  scan_id: number | null;
  payload: Record<string, unknown> | null;
  findings: Finding[];
}

export interface DependencyCheck {
  project_id: number;
  ecosystem: string;
  name: string;
  installed_version: string;
  latest_version: string | null;
  gap: "major" | "minor" | "patch" | "current" | null;
  gap_count: number;
  severity: Severity | null;
  checked_at: number;
  source: "registry" | "offline" | "unknown";
}

export interface Screenshot {
  id: number;
  project_id: number;
  image_ref: string;
  attached_at: number;
  critique_payload: unknown;
}

export interface ProjectReport {
  project: Project;
  axes: AxisResult[];
  dependency_checks: DependencyCheck[];
  screenshot: Screenshot | null;
  previous_health: number | null;
}

export interface ScanRow {
  id: number;
  project_id: number;
  scope: string;
  axes_run: string[];
  started_at: number;
  finished_at: number | null;
  status: string;
  health_score_at_scan: number | null;
  run_mode_label: string;
  critical: number;
  suggested: number;
  optional: number;
}

export interface SkillEntry {
  name: string;
  proficiency: "beginner" | "comfortable" | "expert";
}

export interface Profile {
  skills: SkillEntry[];
  interests: string[];
  tools_hardware: string[];
  goals: string[];
  goals_freeform: string;
  time_per_week: number;
  domains: string[];
  completeness: number;
  updated_at: number;
  last_step: number;
}

export interface Idea {
  id: string;
  title: string;
  pitch: string;
  category: string;
  effort: "S" | "M" | "L";
  impact: "low" | "med" | "high";
  tools_used: string[];
  is_favorite: boolean;
  generated_at: number;
  generation_batch_id: string;
}

/** Local-only Post-MVP gates, persisted inside AppSettings (no remote flag service). */
export interface FeatureFlags {
  /** P2 — more than one project root folder. */
  multi_root: boolean;
  /** P3 — opportunistic UI auto-capture for runnable web projects. */
  auto_capture: boolean;
}

export const DEFAULT_FLAGS: FeatureFlags = { multi_root: false, auto_capture: false };

/**
 * Settings rows written by an older build carry no `flags` key (the Rust side
 * fills it via serde defaults, the web preview does not) — fill the gaps so
 * every consumer can read `flags.x` without a null check.
 */
export function withFlagDefaults(s: AppSettings): AppSettings {
  return { ...s, flags: { ...DEFAULT_FLAGS, ...s.flags } };
}

export interface AppSettings {
  onboarded: boolean;
  axes_enabled: string[];
  offline_mode: boolean;
  theme: "dark" | "light" | "system";
  density: "compact" | "comfortable";
  scan_depth: number;
  model: string;
  engine_url: string;
  results_path: string;
  /** Last version whose release notes were shown; "" on a fresh install. */
  last_seen_version: string;
  flags: FeatureFlags;
}

/** One uncaught frontend error, as written to the local rotating log
 *  (src-tauri/src/logs.rs). Never leaves the machine. */
export interface ClientError {
  kind: "render" | "uncaught" | "unhandled_rejection";
  message: string;
  at: string;
  stack: string;
  component_stack: string;
  route: string;
  app_version: string;
}

export interface UpdateCheck {
  available: boolean;
  current_version: string;
  latest_version: string | null;
  release_url: string | null;
  notes: string | null;
  skipped_offline: boolean;
  /** Microsoft Store copy: the Store installs updates, the app checks none. */
  store_managed: boolean;
  error: string | null;
}

/** Streamed as `update:progress` while an update is downloaded and installed. */
export interface UpdateProgress {
  phase: "downloading" | "installing";
  downloaded: number;
  total: number | null;
}

/** What an update left behind for the next launch (commands.rs `UpdateResume`). */
export interface UpdateResume {
  /** The running version is not the one that started the update. */
  updated: boolean;
  from_version: string;
  current_version: string;
  /** Projects of the interrupted run that still exist. */
  projects: number;
}

export interface ModelStatus {
  engine_reachable: boolean;
  engine_version: string | null;
  model: string;
  installed: boolean;
  size_bytes: number | null;
  state: "ready" | "engine_missing" | "not_installed";
}

export interface ModelInfo {
  name: string;
  size_bytes: number | null;
  installed: boolean;
  vision: boolean;
  description: string;
  ram_gb: number;
}

export interface PriorityItem {
  rank: number;
  severity: Severity;
  title: string;
  recommendation: string;
  project_id: number;
  project_name: string;
  axis: Axis;
  finding_id: number;
  occurrences: number;
}

export interface HeatCell {
  axis: Axis;
  state: "critical" | "suggested" | "optional" | "clean" | "not_run" | "error";
  count: number;
}

export interface HeatmapRow {
  project_id: number;
  project_name: string;
  health_score: number | null;
  cells: HeatCell[];
}

export interface MostCommon {
  title: string;
  count: number;
  axis: Axis;
}

export interface PortfolioReport {
  analyzed: number;
  total: number;
  avg_health: number | null;
  total_criticals: number;
  most_common: MostCommon | null;
  scope_note: string;
  last_run_at: number | null;
  heatmap: HeatmapRow[];
  axes_in_last_run: string[];
  priority: PriorityItem[];
}

export interface DashboardData {
  root: RootInfo | null;
  projects: Project[];
  avg_health: number | null;
  avg_health_delta: number | null;
  open_criticals: number;
  criticals_projects: number;
  resolved_7d: number;
  last_full_scan_at: number | null;
  needs_attention: PriorityItem[];
  analyzed_count: number;
}

export interface QueueEntry {
  project_id: number;
  name: string;
  state: "queued" | "running" | "done" | "failed" | "skipped";
  health_score: number | null;
  health_delta: number | null;
  axes_done: string[];
}

export interface RunStatus {
  active: boolean;
  paused: boolean;
  run_label: string;
  axes: string[];
  total_projects: number;
  done_projects: number;
  failed_projects: number;
  /** Projects the user skipped; counted as handled, not as done. */
  skipped_projects: number;
  started_at: number;
  /** Seconds spent paused (closed pauses only); the clock subtracts them. */
  paused_secs: number;
  /** When the open pause began; null while running. */
  paused_since: number | null;
  /** When the run ended; freezes the clock on the finished screen. */
  ended_at: number | null;
  current_project_id: number | null;
  current_project_name: number | string | null;
  current_axis: Axis | null;
  queue: QueueEntry[];
  log_tail: string[];
  finished: boolean;
  outcome: "complete" | "canceled" | "failed" | null;
}

export interface ScanDiffItem {
  fingerprint: string;
  title: string;
  axis: Axis;
  severity: Severity;
  open_scans: number;
}

export interface ScanDiff {
  resolved: ScanDiffItem[];
  new_items: ScanDiffItem[];
  persisting: ScanDiffItem[];
}

export interface Bootstrap {
  settings: AppSettings;
  root: RootInfo | null;
  project_count: number;
}

export interface DetectedProject {
  name: string;
  abs_path: string;
  type_id: string;
  tech: string[];
  readable: boolean;
}

export interface DetectionResult {
  root: RootInfo;
  projects: DetectedProject[];
}

export interface PullProgress {
  status: string;
  total: number | null;
  completed: number | null;
  done: boolean;
  error: string | null;
  /** Blob digest the engine reports for the layer in flight (sha256:…). */
  digest: string | null;
  /** True only on the final frame of a pull that completed and re-listed. */
  verified: boolean;
}
