//! On-device model engine. Adapter over a local Ollama server (localhost only —
//! the app never talks to a cloud API, spec E2). Structured output is enforced
//! with JSON-schema constrained decoding (spec Decision 1) plus one bounded
//! validate-and-retry pass (spec §7 model-output contract).

use crate::i18n::{self, tr, trf};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub struct Engine {
    pub base_url: String,
    client: reqwest::Client,
}

/// Curated model catalog shown in onboarding/settings. All run fully local.
pub fn catalog() -> Vec<crate::types::ModelInfo> {
    vec![
        crate::types::ModelInfo {
            name: "gemma3:4b".into(),
            size_bytes: Some(3_300_000_000),
            installed: false,
            vision: true,
            description: tr(
                "Default — balanced, understands screenshots (UI axis)",
                "Standard — ausgewogen, versteht Screenshots (UI-Beurteilung)",
            )
            .into(),
            ram_gb: 6,
        },
        crate::types::ModelInfo {
            name: "qwen3:4b".into(),
            size_bytes: Some(2_600_000_000),
            installed: false,
            vision: false,
            description: tr(
                "Strong code reasoning, no vision (UI axis unavailable)",
                "Stark beim Code, sieht keine Bilder (keine UI-Beurteilung)",
            )
            .into(),
            ram_gb: 6,
        },
        crate::types::ModelInfo {
            name: "gemma3:12b".into(),
            size_bytes: Some(8_100_000_000),
            installed: false,
            vision: true,
            description: tr(
                "Slower, better — needs a beefier machine",
                "Langsamer und besser — braucht einen stärkeren Rechner",
            )
            .into(),
            ram_gb: 12,
        },
        crate::types::ModelInfo {
            name: "llama3.2:3b".into(),
            size_bytes: Some(2_000_000_000),
            installed: false,
            vision: false,
            description: tr(
                "Smallest/fastest — lighter findings, no vision",
                "Am kleinsten und schnellsten — knappere Befunde, sieht keine Bilder",
            )
            .into(),
            ram_gb: 4,
        },
    ]
}

#[derive(Debug, Deserialize)]
struct TagsResponse {
    #[serde(default)]
    models: Vec<TagModel>,
}

#[derive(Debug, Deserialize)]
struct TagModel {
    name: String,
    #[serde(default)]
    size: i64,
}

/// One frame of a model download. `digest` carries the blob digest the engine
/// reports for the layer in flight (sha256:…) so the UI can show what it is
/// actually fetching; `verified` is set only on the final frame of a pull that
/// both reported success and turned up in /api/tags afterwards.
#[derive(Debug, Clone, Serialize)]
pub struct PullProgress {
    pub status: String,
    pub total: Option<i64>,
    pub completed: Option<i64>,
    pub done: bool,
    pub error: Option<String>,
    pub digest: Option<String>,
    pub verified: bool,
}

impl PullProgress {
    /// Terminal failure frame. Keeps the last digest so the UI can name the
    /// layer that failed; `verified` stays false, which is what gates activation.
    fn failed(message: &str, digest: Option<String>) -> Self {
        Self {
            status: "error".into(),
            total: None,
            completed: None,
            done: true,
            error: Some(message.to_string()),
            digest,
            verified: false,
        }
    }
}

impl Engine {
    pub fn new(base_url: &str) -> Self {
        Self {
            base_url: base_url.trim_end_matches('/').to_string(),
            client: reqwest::Client::new(),
        }
    }

    pub async fn version(&self) -> Option<String> {
        let resp = self
            .client
            .get(format!("{}/api/version", self.base_url))
            .timeout(std::time::Duration::from_secs(3))
            .send()
            .await
            .ok()?;
        let v: Value = resp.json().await.ok()?;
        v.get("version").and_then(|x| x.as_str()).map(String::from)
    }

    pub async fn installed_models(&self) -> Option<Vec<(String, i64)>> {
        let resp = self
            .client
            .get(format!("{}/api/tags", self.base_url))
            .timeout(std::time::Duration::from_secs(5))
            .send()
            .await
            .ok()?;
        let tags: TagsResponse = resp.json().await.ok()?;
        Some(tags.models.into_iter().map(|m| (m.name, m.size)).collect())
    }

    pub async fn status(&self, model: &str) -> crate::types::ModelStatus {
        let version = self.version().await;
        let engine_reachable = version.is_some();
        let mut installed = false;
        let mut size = None;
        if engine_reachable {
            if let Some(models) = self.installed_models().await {
                for (name, sz) in models {
                    if name == model || name == format!("{model}:latest") {
                        installed = true;
                        size = Some(sz);
                    }
                }
            }
        }
        let state = if !engine_reachable {
            "engine_missing"
        } else if !installed {
            "not_installed"
        } else {
            "ready"
        };
        crate::types::ModelStatus {
            engine_reachable,
            engine_version: version,
            model: model.to_string(),
            installed,
            size_bytes: size,
            state: state.into(),
        }
    }

    /// Streaming pull with determinate progress + digest-verify sub-state —
    /// drives the onboarding download bar (design doc §04).
    ///
    /// A pull counts as complete only when the engine reports `success` *and*
    /// the model then shows up in /api/tags. An interrupted stream, a digest
    /// mismatch, or a model that never registers all end as terminal error
    /// frames with `verified: false`, and the model stays not-ready. Every
    /// failure path emits its own frame, so callers only forward frames.
    pub async fn pull<F: FnMut(PullProgress)>(
        &self,
        model: &str,
        mut on_progress: F,
    ) -> Result<(), String> {
        use futures_util::StreamExt;
        let resp = match self
            .client
            .post(format!("{}/api/pull", self.base_url))
            .json(&json!({ "model": model, "stream": true }))
            .send()
            .await
        {
            Ok(r) => r,
            Err(e) => {
                let msg = trf!("engine unreachable: {e}", "Engine nicht erreichbar: {e}");
                on_progress(PullProgress::failed(&msg, None));
                return Err(msg);
            }
        };
        if !resp.status().is_success() {
            let msg = trf!("pull failed: HTTP {}", "Download fehlgeschlagen: HTTP {}", resp.status());
            on_progress(PullProgress::failed(&msg, None));
            return Err(msg);
        }
        let mut stream = resp.bytes_stream();
        let mut buf = Vec::new();
        let mut digest: Option<String> = None;
        let mut reported_success = false;
        while let Some(chunk) = stream.next().await {
            let chunk = match chunk {
                Ok(c) => c,
                Err(e) => {
                    let msg = trf!("download interrupted: {e}", "Download unterbrochen: {e}");
                    on_progress(PullProgress::failed(&msg, digest));
                    return Err(msg);
                }
            };
            buf.extend_from_slice(&chunk);
            while let Some(pos) = buf.iter().position(|b| *b == b'\n') {
                let line: Vec<u8> = buf.drain(..=pos).collect();
                if let Ok(v) = serde_json::from_slice::<Value>(&line) {
                    // A digest mismatch arrives as a plain error line.
                    if let Some(err) = v.get("error").and_then(|e| e.as_str()) {
                        let msg = err.to_string();
                        on_progress(PullProgress::failed(&msg, digest));
                        return Err(msg);
                    }
                    if let Some(d) = v.get("digest").and_then(|d| d.as_str()) {
                        digest = Some(d.to_string());
                    }
                    let status = v
                        .get("status")
                        .and_then(|s| s.as_str())
                        .unwrap_or("")
                        .to_string();
                    reported_success |= status == "success";
                    on_progress(PullProgress {
                        status,
                        total: v.get("total").and_then(|t| t.as_i64()),
                        completed: v.get("completed").and_then(|t| t.as_i64()),
                        // Not done until the post-pull check below clears it.
                        done: false,
                        error: None,
                        digest: digest.clone(),
                        verified: false,
                    });
                }
            }
        }
        if !reported_success {
            let msg = tr(
                "download ended before the engine reported success — the model is incomplete",
                "Der Download endete, bevor die Engine den Erfolg gemeldet hat — das Modell ist unvollständig",
            )
            .to_string();
            on_progress(PullProgress::failed(&msg, digest));
            return Err(msg);
        }
        // The engine only lists a model once its manifest is written and every
        // blob digest checked out, so this is the honest "did it land" gate.
        // An unreachable engine yields an empty list and so fails closed.
        let landed = self
            .installed_models()
            .await
            .unwrap_or_default()
            .into_iter()
            .any(|(name, _)| name == model || name == format!("{model}:latest"));
        if !landed {
            let msg = trf!(
                "{model} finished downloading but the engine does not list it — treating the pull as incomplete",
                "{model} wurde heruntergeladen, aber die Engine führt es nicht auf — der Download gilt als unvollständig"
            );
            on_progress(PullProgress::failed(&msg, digest));
            return Err(msg);
        }
        on_progress(PullProgress {
            status: "verified".into(),
            total: None,
            completed: None,
            done: true,
            error: None,
            digest,
            verified: true,
        });
        Ok(())
    }

    pub async fn delete(&self, model: &str) -> Result<(), String> {
        let resp = self
            .client
            .delete(format!("{}/api/delete", self.base_url))
            .json(&json!({ "model": model }))
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if resp.status().is_success() {
            Ok(())
        } else {
            Err(trf!("delete failed: HTTP {}", "Löschen fehlgeschlagen: HTTP {}", resp.status()))
        }
    }

    /// Quick sanity generation — Settings "Test model".
    pub async fn test(&self, model: &str) -> Result<String, String> {
        let schema = json!({
            "type": "object",
            "properties": { "ok": { "type": "boolean" } },
            "required": ["ok"]
        });
        let v = self
            .generate_structured(model, "Reply with {\"ok\": true}.", &schema, &[], 30)
            .await?;
        if v.get("ok").and_then(|b| b.as_bool()) == Some(true) {
            Ok("pass".into())
        } else {
            Err(tr(
                "model responded but failed the schema test",
                "Das Modell hat geantwortet, aber den Formattest nicht bestanden",
            )
            .into())
        }
    }

    /// One structured-output call. `images` are base64-encoded (UI axis).
    /// Never leaks raw prose: on invalid output retries once with a stricter
    /// instruction, then errors (axis renders its retry card).
    pub async fn generate_structured(
        &self,
        model: &str,
        prompt: &str,
        schema: &Value,
        images: &[String],
        timeout_secs: u64,
    ) -> Result<Value, String> {
        let mut last_err = String::new();
        for attempt in 0..2 {
            let strict_prompt = if attempt == 0 {
                prompt.to_string()
            } else {
                format!("{prompt}\n\nIMPORTANT: respond with ONLY valid JSON matching the schema. No prose, no markdown fences.")
            };
            let mut message = json!({ "role": "user", "content": strict_prompt });
            if !images.is_empty() {
                message["images"] = json!(images);
            }
            let body = json!({
                "model": model,
                "messages": [message],
                "stream": false,
                "format": schema,
                "options": { "temperature": if attempt == 0 { 0.2 } else { 0.0 }, "num_ctx": 8192 }
            });
            let resp = self
                .client
                .post(format!("{}/api/chat", self.base_url))
                .timeout(std::time::Duration::from_secs(timeout_secs))
                .json(&body)
                .send()
                .await
                .map_err(|e| trf!("model call failed: {e}", "Modellaufruf fehlgeschlagen: {e}"))?;
            if !resp.status().is_success() {
                let code = resp.status();
                let text = resp.text().await.unwrap_or_default();
                last_err = trf!("model error HTTP {code}: {text}", "Modellfehler HTTP {code}: {text}");
                continue;
            }
            let v: Value = resp.json().await.map_err(|e| e.to_string())?;
            let content = v
                .get("message")
                .and_then(|m| m.get("content"))
                .and_then(|c| c.as_str())
                .unwrap_or("");
            let cleaned = content
                .trim()
                .trim_start_matches("```json")
                .trim_start_matches("```")
                .trim_end_matches("```")
                .trim();
            match serde_json::from_str::<Value>(cleaned) {
                Ok(parsed) => return Ok(parsed),
                Err(e) => {
                    last_err = trf!("analysis output invalid ({e})", "Ungültige Antwort des Modells ({e})");
                }
            }
        }
        Err(last_err)
    }
}

/// The fixed per-axis finding schema (spec §7 model-output contract).
pub fn findings_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "findings": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "severity": { "type": "string", "enum": ["critical", "suggested", "optional"] },
                        "title": { "type": "string" },
                        "explanation": { "type": "string" },
                        "recommendation": { "type": "string" },
                        "file_refs": { "type": "array", "items": { "type": "string" } },
                        "finding_type": { "type": "string" },
                        "primary_target": { "type": "string" }
                    },
                    "required": ["severity", "title", "explanation", "recommendation", "finding_type", "primary_target"]
                }
            }
        },
        "required": ["findings"]
    })
}

#[derive(Debug, Deserialize, Clone)]
pub struct ModelFinding {
    pub severity: String,
    pub title: String,
    pub explanation: String,
    pub recommendation: String,
    #[serde(default)]
    pub file_refs: Vec<String>,
    pub finding_type: String,
    pub primary_target: String,
}

pub fn parse_findings(v: &Value) -> Result<Vec<ModelFinding>, String> {
    let arr = v
        .get("findings")
        .cloned()
        .ok_or_else(|| tr("missing findings array", "Die Antwort enthält keine Befunde").to_string())?;
    let mut parsed: Vec<ModelFinding> = serde_json::from_value(arr)
        .map_err(|e| trf!("bad findings: {e}", "Unbrauchbare Befunde: {e}"))?;
    for f in &mut parsed {
        f.title = i18n::swiss(std::mem::take(&mut f.title));
        f.explanation = i18n::swiss(std::mem::take(&mut f.explanation));
        f.recommendation = i18n::swiss(std::mem::take(&mut f.recommendation));
        if !["critical", "suggested", "optional"].contains(&f.severity.as_str()) {
            f.severity = "optional".into();
        }
    }
    Ok(parsed)
}
