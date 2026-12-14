//! Module 2 — Personal Idea Generator (spec F13, §7). Profile in, categorized
//! effort/impact-tagged ideas out. Personal-use only — the prompt forbids
//! market/monetization framing. Generated ideas are ephemeral; only favorites
//! persist (spec Decision 8).

use crate::i18n::{self, tr};
use crate::model::Engine;
use crate::types::{now_epoch, Idea, Profile};
use serde_json::{json, Value};

fn ideas_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "ideas": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "title": { "type": "string" },
                        "pitch": { "type": "string" },
                        "category": { "type": "string" },
                        "effort": { "type": "string", "enum": ["S", "M", "L"] },
                        "impact": { "type": "string", "enum": ["low", "med", "high"] },
                        "tools_used": { "type": "array", "items": { "type": "string" } }
                    },
                    "required": ["title", "pitch", "category", "effort", "impact", "tools_used"]
                }
            }
        },
        "required": ["ideas"]
    })
}

fn profile_prompt(profile: &Profile) -> String {
    let skills = profile
        .skills
        .iter()
        .map(|s| format!("{} ({})", s.name, s.proficiency))
        .collect::<Vec<_>>()
        .join(", ");
    format!(
        "Skills: {skills}\nInterests: {}\nTools & hardware owned: {}\nGoals: {}{}\nTime available per week: {} hours\nDomains of interest: {}",
        profile.interests.join(", "),
        profile.tools_hardware.join(", "),
        profile.goals.join(", "),
        if profile.goals_freeform.is_empty() {
            String::new()
        } else {
            format!(" — {}", profile.goals_freeform)
        },
        profile.time_per_week,
        profile.domains.join(", ")
    )
}

const RULES: &str = "Rules: These are PERSONAL projects for the user's own use — never mention markets, monetization, startups, customers or selling. Ground every idea in the tools/hardware they actually own and the skills they have. Effort S = a weekend, M = a couple of weeks of spare time, L = a longer commitment; respect their weekly time budget. category must be one of their stated domains (title-case). tools_used lists the of their own tools/skills the idea draws on.";

pub async fn generate(
    engine: &Engine,
    model: &str,
    profile: &Profile,
    count: usize,
) -> Result<Vec<Idea>, String> {
    let prompt = format!(
        "You are Codescry's idea generator. Based on this developer's profile, generate exactly {count} distinct project ideas spread across their domains. {RULES}\n\nProfile:\n{}",
        profile_prompt(profile)
    ) + &i18n::prose_rule("title and pitch");
    let v = engine
        .generate_structured(model, &prompt, &ideas_schema(), &[], 300)
        .await?;
    parse_ideas(&v)
}

pub async fn regenerate_one(
    engine: &Engine,
    model: &str,
    profile: &Profile,
    replacing: &Idea,
    existing_titles: &[String],
) -> Result<Idea, String> {
    let prompt = format!(
        "You are Codescry's idea generator. Generate exactly 1 fresh project idea in the category \"{}\" to replace \"{}\". It must be different from all of these existing ideas: {}. {RULES}\n\nProfile:\n{}",
        replacing.category,
        replacing.title,
        existing_titles.join("; "),
        profile_prompt(profile)
    ) + &i18n::prose_rule("title and pitch");
    let v = engine
        .generate_structured(model, &prompt, &ideas_schema(), &[], 300)
        .await?;
    parse_ideas(&v)?
        .into_iter()
        .next()
        .ok_or_else(|| tr("model returned no idea", "Das Modell hat keine Idee geliefert").to_string())
}

fn parse_ideas(v: &Value) -> Result<Vec<Idea>, String> {
    let arr = v
        .get("ideas")
        .and_then(|i| i.as_array())
        .ok_or_else(|| tr("missing ideas array", "Die Antwort enthält keine Ideen").to_string())?;
    let batch = format!("batch-{}", now_epoch());
    let mut out = Vec::new();
    for (i, item) in arr.iter().enumerate() {
        let get = |k: &str| item.get(k).and_then(|x| x.as_str()).unwrap_or("").to_string();
        let effort = match get("effort").as_str() {
            "S" | "M" | "L" => get("effort"),
            _ => "M".into(),
        };
        let impact = match get("impact").as_str() {
            "low" | "med" | "high" => get("impact"),
            _ => "med".into(),
        };
        let title = get("title");
        if title.is_empty() {
            continue;
        }
        out.push(Idea {
            id: format!("{batch}-{i}"),
            title: i18n::swiss(title),
            pitch: i18n::swiss(get("pitch")),
            category: get("category"),
            effort,
            impact,
            tools_used: item
                .get("tools_used")
                .and_then(|t| t.as_array())
                .map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect())
                .unwrap_or_default(),
            is_favorite: false,
            generated_at: now_epoch(),
            generation_batch_id: batch.clone(),
        });
    }
    if out.is_empty() {
        return Err(tr(
            "model returned no usable ideas",
            "Das Modell hat keine brauchbaren Ideen geliefert",
        )
        .into());
    }
    Ok(out)
}
