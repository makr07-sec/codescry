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
    if !german() {
        return String::new();
    }
    format!(
        "\n\nWrite {fields} in German: Swiss Standard German with umlauts, \"ss\" instead of \"ß\", addressing the reader as \"du\". Everything else (slugs, enum values, category names, file names, package names, code) stays exactly as it is in English."
    )
}

/// Model prose in Swiss spelling, whatever the model made of the instruction.
pub fn swiss(text: String) -> String {
    if german() {
        text.replace('ß', "ss")
    } else {
        text
    }
}
