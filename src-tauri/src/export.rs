//! Local export (spec F15): reports and priority list as .md / .json. Files
//! are written wherever the user points the save dialog — never uploaded.

use crate::scan::axis_label;
use crate::types::{PriorityItem, ProjectReport};

fn fmt_time(epoch: Option<i64>) -> String {
    match epoch {
        None => "—".into(),
        Some(t) => {
            // Simple UTC date-time without a chrono dependency.
            let days = t / 86400;
            let (mut y, mut rem) = (1970i64, days);
            loop {
                let leap = (y % 4 == 0 && y % 100 != 0) || y % 400 == 0;
                let len = if leap { 366 } else { 365 };
                if rem < len {
                    break;
                }
                rem -= len;
                y += 1;
            }
            let leap = (y % 4 == 0 && y % 100 != 0) || y % 400 == 0;
            let months = [31, if leap { 29 } else { 28 }, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
            let mut m = 0;
            while rem >= months[m] {
                rem -= months[m];
                m += 1;
            }
            let secs = t % 86400;
            format!("{y}-{:02}-{:02} {:02}:{:02} UTC", m + 1, rem + 1, secs / 3600, (secs % 3600) / 60)
        }
    }
}

pub fn report_markdown(report: &ProjectReport) -> String {
    let p = &report.project;
    let mut md = String::new();
    md.push_str(&format!("# Codescry report — {}\n\n", p.name));
    md.push_str(&format!("- **Path:** `{}`\n", p.abs_path));
    md.push_str(&format!("- **Type:** {}\n", p.type_display));
    md.push_str(&format!(
        "- **Health score:** {} ({})\n",
        p.health_score.map(|h| h.to_string()).unwrap_or_else(|| "—".into()),
        band(p.health_score)
    ));
    md.push_str(&format!(
        "- **Open findings:** {} critical · {} suggested · {} optional\n",
        p.open_critical, p.open_suggested, p.open_optional
    ));
    md.push_str(&format!("- **Last analyzed:** {}\n\n", fmt_time(p.last_analyzed_at)));
    for axis in &report.axes {
        md.push_str(&format!("## {}\n\n", axis_label(&axis.axis)));
        match axis.status.as_str() {
            "not_run" => md.push_str("_Not analyzed — run this axis._\n\n"),
            "failed" => md.push_str(&format!(
                "_Analysis incomplete: {}_\n\n",
                axis.error.clone().unwrap_or_else(|| "unknown error".into())
            )),
            _ => {
                if axis.axis == "outdated" && !report.dependency_checks.is_empty() {
                    md.push_str("| Dependency | Installed | Latest | Gap |\n|---|---|---|---|\n");
                    for c in &report.dependency_checks {
                        md.push_str(&format!(
                            "| `{}` | {} | {} | {} |\n",
                            c.name,
                            c.installed_version,
                            c.latest_version.clone().unwrap_or_else(|| "—".into()),
                            c.gap
                                .clone()
                                .map(|g| if c.gap_count > 1 { format!("{g} ×{}", c.gap_count) } else { g })
                                .unwrap_or_else(|| "—".into())
                        ));
                    }
                    md.push('\n');
                }
                if axis.findings.is_empty() {
                    md.push_str("_No findings._\n\n");
                }
                for f in &axis.findings {
                    let state = match f.user_state.as_str() {
                        "resolved" => " · resolved",
                        "snoozed" => " · snoozed",
                        _ if f.reopened => " · reopened",
                        _ => "",
                    };
                    md.push_str(&format!("### [{}{}] {}\n\n", f.severity, state, f.title));
                    md.push_str(&format!("{}\n\n**Do this:** {}\n\n", f.explanation, f.recommendation));
                    if !f.file_refs.is_empty() {
                        md.push_str(&format!("Files: `{}`\n\n", f.file_refs.join("`, `")));
                    }
                }
            }
        }
    }
    md.push_str("---\n_Generated locally by Codescry — nothing left your machine._\n");
    md
}

fn band(score: Option<i64>) -> &'static str {
    match score {
        None => "not analyzed",
        Some(s) if s < 50 => "At risk",
        Some(s) if s < 80 => "Fair",
        _ => "Healthy",
    }
}

pub fn priority_markdown(items: &[PriorityItem]) -> String {
    let mut md = String::from("# Codescry — priority action list\n\n");
    for item in items {
        md.push_str(&format!(
            "{}. **[{}] {}** — {} · _{}_\n   - {}\n",
            item.rank,
            item.severity,
            item.title,
            item.project_name,
            axis_label(&item.axis),
            item.recommendation
        ));
    }
    md.push_str("\n---\n_Generated locally by Codescry._\n");
    md
}
