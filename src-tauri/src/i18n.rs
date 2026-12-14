//! The language of every text the Rust side writes: errors, run logs and labels,
//! the built-in findings, exports and what the model is asked to write. The
//! webview owns the choice and reports it through `set_language`.
//!
//! Ids and enum values (axis, severity, finding_type, state) stay English: they
//! are stored, compared and matched across scans. Texts that are stored (findings,
//! run labels) keep the language they were written in.

use std::sync::atomic::{AtomicBool, Ordering};

static GERMAN: AtomicBool = AtomicBool::new(false);

/// `"de"` is German; everything else is English.
pub fn set(lang: &str) {
    GERMAN.store(lang == "de", Ordering::SeqCst);
}

pub fn german() -> bool {
    GERMAN.load(Ordering::SeqCst)
}

/// A fixed text in the current language.
pub fn tr(en: &'static str, de: &'static str) -> &'static str {
    if german() {
        de
    } else {
        en
    }
}

/// `format!` with one template per language.
macro_rules! trf {
    ($en:literal, $de:literal $(, $arg:expr)* $(,)?) => {
        if $crate::i18n::german() {
            format!($de $(, $arg)*)
        } else {
            format!($en $(, $arg)*)
        }
    };
}
pub(crate) use trf;

/// Appended to a model prompt so the prose comes back in the app's language.
/// `fields` names the JSON fields a person reads. Empty in English.
pub fn prose_rule(fields: &str) -> String {
    prose_rule_for(german(), fields)
}

fn prose_rule_for(german: bool, fields: &str) -> String {
    if !german {
        return String::new();
    }
    format!(
        "\n\nWrite {fields} in German: Swiss Standard German with umlauts, \"ss\" instead of \"ß\", addressing the reader as \"du\". Everything else (slugs, enum values, category names, file names, package names, code) stays exactly as it is in English."
    )
}

/// `prose_rule` for a findings prompt. finding_type and primary_target make a
/// finding's fingerprint, so they must not change with the language: a resolved
/// or snoozed finding would come back as new after a switch.
pub fn findings_rule(fields: &str) -> String {
    findings_rule_for(german(), fields)
}

fn findings_rule_for(german: bool, fields: &str) -> String {
    if !german {
        return String::new();
    }
    prose_rule_for(true, fields)
        + " finding_type and primary_target identify a finding across scans: write them in English, exactly as you would in an English answer, never translated."
}

/// Model prose in Swiss spelling, whatever the model made of the instruction.
pub fn swiss(text: String) -> String {
    if german() {
        text.replace('ß', "ss")
    } else {
        text
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn english_prompts_get_no_rule() {
        assert_eq!(prose_rule_for(false, "title"), "");
        assert_eq!(findings_rule_for(false, "title"), "");
    }

    #[test]
    fn german_findings_rule_keeps_the_fingerprint_fields_english() {
        let rule = findings_rule_for(true, "title");
        assert!(rule.starts_with(&prose_rule_for(true, "title")));
        assert!(rule.contains("finding_type and primary_target"));
        assert!(rule.contains("in English"));
        assert!(!prose_rule_for(true, "title and pitch").contains("primary_target"));
    }
}
