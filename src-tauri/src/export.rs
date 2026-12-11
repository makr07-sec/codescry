//! Local export (spec F15): reports and priority list as .md / .json. Files
//! are written wherever the user points the save dialog — never uploaded.

use crate::i18n::{german, tr, trf};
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
            let (month, day) = (m + 1, rem + 1);
            let (hour, minute) = (secs / 3600, (secs % 3600) / 60);
            if german() {
                format!("{day:02}.{month:02}.{y} {hour:02}:{minute:02} UTC")
            } else {
                format!("{y}-{month:02}-{day:02} {hour:02}:{minute:02} UTC")
            }
        }
    }
}

/// A stored severity id as a word.
fn severity_name(id: &str) -> &str {
    match id {
        "critical" => tr("critical", "kritisch"),
        "suggested" => tr("suggested", "empfohlen"),
        _ => id,
    }
}

/// A stored version gap (major / minor / patch) as a word.
pub fn gap_name(id: &str) -> String {
    match id {
        "major" => tr("major", "Major").into(),
        "minor" => tr("minor", "Minor").into(),
        "patch" => tr("patch", "Patch").into(),
        _ => id.into(),
    }
}

pub fn report_markdown(report: &ProjectReport) -> String {
    let p = &report.project;
    let mut md = String::new();
    md.push_str(&trf!("# Codescry report — {}\n\n", "# Codescry-Bericht — {}\n\n", p.name));
    md.push_str(&trf!("- **Path:** `{}`\n", "- **Pfad:** `{}`\n", p.abs_path));
    md.push_str(&trf!("- **Type:** {}\n", "- **Typ:** {}\n", p.type_display));
    md.push_str(&trf!(
        "- **Health score:** {} ({})\n",
        "- **Zustandswert:** {} ({})\n",
        p.health_score.map(|h| h.to_string()).unwrap_or_else(|| "—".into()),
        band(p.health_score)
    ));
    md.push_str(&trf!(
        "- **Open findings:** {} critical · {} suggested · {} optional\n",
        "- **Offene Befunde:** {} kritisch · {} empfohlen · {} optional\n",
        p.open_critical,
        p.open_suggested,
        p.open_optional
    ));
    md.push_str(&trf!(
        "- **Last analyzed:** {}\n\n",
        "- **Zuletzt geprüft:** {}\n\n",
        fmt_time(p.last_analyzed_at)
    ));
    for axis in &report.axes {
        md.push_str(&format!("## {}\n\n", axis_label(&axis.axis)));
        match axis.status.as_str() {
            "not_run" => md.push_str(tr(
                "_Not analyzed — run this axis._\n\n",
                "_Nicht geprüft — starte diesen Bereich._\n\n",
            )),
            "failed" => md.push_str(&trf!(
                "_Analysis incomplete: {}_\n\n",
                "_Analyse unvollständig: {}_\n\n",
                axis.error.clone().unwrap_or_else(|| tr("unknown error", "unbekannter Fehler").into())
            )),
            _ => {
                if axis.axis == "outdated" && !report.dependency_checks.is_empty() {
                    md.push_str(tr(
                        "| Dependency | Installed | Latest | Gap |\n|---|---|---|---|\n",
                        "| Abhängigkeit | Installiert | Neuste | Rückstand |\n|---|---|---|---|\n",
                    ));
                    for c in &report.dependency_checks {
                        md.push_str(&format!(
                            "| `{}` | {} | {} | {} |\n",
                            c.name,
                            c.installed_version,
                            c.latest_version.clone().unwrap_or_else(|| "—".into()),
                            c.gap
                                .as_deref()
                                .map(gap_name)
                                .map(|g| if c.gap_count > 1 { format!("{g} ×{}", c.gap_count) } else { g })
                                .unwrap_or_else(|| "—".into())
                        ));
                    }
                    md.push('\n');
                }
                if axis.findings.is_empty() {
                    md.push_str(tr("_No findings._\n\n", "_Keine Befunde._\n\n"));
                }
                for f in &axis.findings {
                    let state = match f.user_state.as_str() {
                        "resolved" => tr(" · resolved", " · erledigt"),
                        "snoozed" => tr(" · snoozed", " · zurückgestellt"),
                        _ if f.reopened => tr(" · reopened", " · wieder offen"),
                        _ => "",
                    };
                    md.push_str(&format!("### [{}{}] {}\n\n", severity_name(&f.severity), state, f.title));
                    md.push_str(&trf!(
                        "{}\n\n**Do this:** {}\n\n",
                        "{}\n\n**Zu tun:** {}\n\n",
                        f.explanation,
                        f.recommendation
                    ));
                    if !f.file_refs.is_empty() {
                        md.push_str(&trf!("Files: `{}`\n\n", "Dateien: `{}`\n\n", f.file_refs.join("`, `")));
                    }
                }
            }
        }
    }
    md.push_str(tr(
        "---\n_Generated locally by Codescry — nothing left your machine._\n",
        "---\n_Lokal von Codescry erstellt — nichts hat deinen Rechner verlassen._\n",
    ));
    md
}

fn band(score: Option<i64>) -> &'static str {
    match score {
        None => tr("not analyzed", "nicht geprüft"),
        Some(s) if s < 50 => tr("At risk", "Gefährdet"),
        Some(s) if s < 80 => tr("Fair", "Mittel"),
        _ => tr("Healthy", "Gesund"),
    }
}

pub fn priority_markdown(items: &[PriorityItem]) -> String {
    let mut md = String::from(tr(
        "# Codescry — priority action list\n\n",
        "# Codescry — Aufgabenliste nach Dringlichkeit\n\n",
    ));
    for item in items {
        md.push_str(&format!(
            "{}. **[{}] {}** — {} · _{}_\n   - {}\n",
            item.rank,
            severity_name(&item.severity),
            item.title,
            item.project_name,
            axis_label(&item.axis),
            item.recommendation
        ));
    }
    md.push_str(tr(
        "\n---\n_Generated locally by Codescry._\n",
        "\n---\n_Lokal von Codescry erstellt._\n",
    ));
    md
}
