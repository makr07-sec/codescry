//! On-device code retrieval for the model-graded axes (Missing, Feature, Bloat).
//!
//! Before this module the model only ever saw a file tree, a README and a
//! manifest — never a line of the project's source. Now each scan walks the
//! project once, splits its source files into definition-sized chunks, and each
//! axis asks for the few chunks that best match its own question. Those chunks go
//! into the prompt as short, bounded excerpts.
//!
//! Ranking is two lexical rankers fused with reciprocal-rank fusion (RRF):
//!
//! - **content** — BM25 over the chunk text, with identifier-aware tokens
//!   (`sendWelcomeEmail` → send · welcome · email, `snake_case` split, light
//!   stemming, a small table of common code abbreviations);
//! - **names** — BM25 over the chunk's path plus the signature lines it defines,
//!   so `middleware/rateLimit.ts` answers "rate limiting" even when the body says
//!   "token bucket".
//!
//! Everything is deterministic and in-process: no embedding model, no network,
//! nothing written to disk. The walk uses the same containment guard as every
//! other walker ([`paths::resolve_child`]), so a symlink cannot pull a file from
//! outside the project into a prompt. `testdata/retrieval-eval/` holds the
//! offline evaluation (`cargo test retrieval_eval -- --nocapture`).

use crate::paths;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

/// Hard caps on what one project's index may read. A huge monorepo gets a
/// partial index rather than a long stall before the first model call.
const MAX_FILES: usize = 400;
const MAX_FILE_BYTES: u64 = 200_000;
const MAX_TOTAL_BYTES: usize = 8_000_000;
/// Safety stop for absurd trees. Far above any real project, because the walk is
/// alphabetical and a lower limit could end it inside `assets/` before `src/`. Plain
/// files that don't match cost only a name check.
const MAX_ENTRIES: usize = 1_000_000;
const MAX_DEPTH: u32 = 8;
/// Average line length above which a file is treated as minified/generated.
const MAX_AVG_LINE_LEN: usize = 300;

const MAX_CHUNK_LINES: usize = 60;
const MIN_CHUNK_LINES: usize = 6;
const WINDOW_OVERLAP: usize = 10;

/// Prompt budget for excerpts. `num_ctx` is 8192 tokens; the existing context
/// (tree, README, manifest, instructions) is roughly 2k of them, so ~6000
/// characters of code (~1.7k tokens) leaves ample room for the answer.
pub const EXCERPT_BUDGET_CHARS: usize = 6000;
const MAX_EXCERPTS: usize = 6;
const MAX_EXCERPT_CHARS: usize = 1500;
const MAX_EXCERPTS_PER_FILE: usize = 2;

const RRF_K: f64 = 60.0;
const BM25_K1: f64 = 1.2;
const BM25_B: f64 = 0.75;

/// What each model-graded axis asks the index for. Phrased as bags of the words
/// that code relevant to the axis tends to contain, not as prose. No `secret` or
/// `password` here: those words would rank exactly the chunks that hold credentials.
pub const MISSING_QUERY: &str = "error handling try catch except raise throw external call fetch http request \
    response client api send upload stripe smtp mail payment webhook timeout retry input validation validate \
    sanitize request body params schema environment variable env config database query";
pub const FEATURE_QUERY: &str = "main entry point start server listen app router routes page screen command \
    line cli args handler job worker schedule";
pub const BLOAT_QUERY: &str = "deprecated legacy unused old obsolete dead code todo fixme hack workaround \
    remove copied duplicate copy backup tmp temp";

/// Directories that hold dependencies, build output, caches or credentials — never
/// source worth showing. Dot-directories are skipped separately.
const SKIP_DIRS: &[&str] = &[
    "node_modules", "target", "dist", "build", "out", "coverage", "vendor", "venv", "__pycache__",
    "obj", "site-packages", "bower_components", "secrets", "credentials",
];

const SOURCE_EXTS: &[&str] = &[
    "rs", "py", "pyi", "js", "jsx", "ts", "tsx", "mjs", "cjs", "vue", "svelte", "astro", "go", "java",
    "kt", "kts", "scala", "cs", "fs", "vb", "gd", "rb", "php", "swift", "m", "mm", "c", "h", "cc",
    "cpp", "hpp", "cxx", "lua", "dart", "ex", "exs", "erl", "hs", "ml", "clj", "sh", "bash", "zsh",
    "ps1", "sql", "toml", "yaml", "yml", "gradle", "tf",
];

/// Lockfiles and other machine-written files that share a source extension.
const SKIP_FILES: &[&str] = &["pnpm-lock.yaml", "package-lock.yaml"];

/// Names that say the file holds credentials. This walk does not read `.gitignore`,
/// which is where such files usually are listed. In code files only the exact stems
/// count: `ForgotPassword.tsx` is application code the model should see.
const SENSITIVE_STEMS: &[&str] = &["secret", "secrets", "credential", "credentials", "passwords", "local_settings"];
const SENSITIVE_NAME_PARTS: &[&str] = &["secret", "credential", "password", "passwd"];
const CONFIG_EXTS: &[&str] = &["yaml", "yml", "toml"];
/// Parts of a `.sql` name that mean a data dump rather than a schema.
const DUMP_NAME_PARTS: &[&str] = &["dump", "backup"];

#[derive(Debug, Clone)]
pub struct SourceFile {
    /// Relative to the project root, `/`-separated.
    pub path: String,
    pub text: String,
}

#[derive(Debug, Clone)]
struct Chunk {
    path: String,
    start_line: usize,
    end_line: usize,
    text: String,
    /// Signature lines of the definitions that start inside this chunk.
    signatures: Vec<String>,
}

/// One excerpt as it goes into a prompt.
#[derive(Debug, Clone, PartialEq)]
pub struct Excerpt {
    pub path: String,
    pub start_line: usize,
    pub end_line: usize,
    pub text: String,
}

/// Retrieval switches. Production uses [`Options::default`] (everything on);
/// the offline evaluation turns them off one by one to measure each.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Options {
    /// Cut files at definition boundaries instead of fixed windows.
    code_aware_chunks: bool,
    /// Identifier splitting, stop words, stemming and abbreviations.
    code_tokens: bool,
    /// Second ranker over path + signatures, fused with RRF.
    names_ranker: bool,
}

impl Default for Options {
    fn default() -> Self {
        Self { code_aware_chunks: true, code_tokens: true, names_ranker: true }
    }
}

// ---------- walking ----------

/// Read the project's source files, bounded by the caps above, and say whether
/// a cap stopped the walk. Entries that resolve outside `dir` are skipped, exactly
/// like every other walker.
pub fn collect_sources(dir: &Path) -> (Vec<SourceFile>, bool) {
    let Ok(base) = std::fs::canonicalize(dir) else {
        return (Vec::new(), false);
    };
    let mut walk = Walk { base: &base, out: Vec::new(), seen: HashSet::new(), bytes: 0, entries: 0 };
    walk.seen.insert(base.clone());
    walk.dir(&base, "", MAX_DEPTH);
    let capped = walk.full();
    (walk.out, capped)
}

struct Walk<'a> {
    base: &'a Path,
    out: Vec<SourceFile>,
    /// Canonical paths already visited — an in-project link must not index the
    /// same folder or file twice.
    seen: HashSet<PathBuf>,
    bytes: usize,
    entries: usize,
}

impl Walk<'_> {
    fn full(&self) -> bool {
        self.out.len() >= MAX_FILES || self.bytes >= MAX_TOTAL_BYTES || self.entries >= MAX_ENTRIES
    }

    fn dir(&mut self, dir: &Path, rel: &str, depth: u32) {
        if depth == 0 || self.full() {
            return;
        }
        let Ok(rd) = std::fs::read_dir(dir) else {
            return;
        };
        let mut entries: Vec<_> = rd.flatten().collect();
        entries.sort_by_key(|e| e.file_name());
        for entry in entries {
            if self.full() {
                return;
            }
            self.entries += 1;
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with('.') {
                continue;
            }
            // Before the costly resolve: a plain file is judged by its name alone.
            if entry.file_type().is_ok_and(|t| t.is_file()) && !is_source_name(&name) {
                continue;
            }
            let Some(real) = paths::resolve_child(self.base, &entry.path()) else {
                continue;
            };
            // The name may be a link: judge what it resolves to as well, so
            // `libs -> node_modules` or `conf -> .secrets` stays out.
            if real.strip_prefix(self.base).is_ok_and(is_skipped_path) {
                continue;
            }
            if !self.seen.insert(real.clone()) {
                continue;
            }
            let child_rel = if rel.is_empty() { name.clone() } else { format!("{rel}/{name}") };
            if real.is_dir() {
                if !SKIP_DIRS.contains(&name.as_str()) {
                    self.dir(&real, &child_rel, depth - 1);
                }
            } else if is_source_name(&name) && real.file_name().is_some_and(|n| is_source_name(&n.to_string_lossy())) {
                self.file(&real, child_rel);
            }
        }
    }

    fn file(&mut self, real: &Path, rel: String) {
        let Ok(meta) = std::fs::metadata(real) else {
            return;
        };
        if !meta.is_file() || meta.len() > MAX_FILE_BYTES {
            return;
        }
        // Non-UTF-8 (binary, or an exotic encoding) fails here and is skipped.
        let Ok(text) = std::fs::read_to_string(real) else {
            return;
        };
        if text.contains('\0') || text.trim().is_empty() {
            return;
        }
        let lines = text.lines().count().max(1);
        if text.len() / lines > MAX_AVG_LINE_LEN {
            return; // minified bundle or generated blob
        }
        self.bytes += text.len();
        self.out.push(SourceFile { path: rel, text });
    }
}

fn is_skipped_path(rel: &Path) -> bool {
    rel.components().any(|c| {
        let name = c.as_os_str().to_string_lossy();
        name.starts_with('.') || SKIP_DIRS.contains(&name.as_ref())
    })
}

fn is_source_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    if SKIP_FILES.contains(&lower.as_str()) || lower.contains(".min.") || lower.ends_with(".bundle.js") {
        return false;
    }
    let name = Path::new(&lower);
    let stem = name.file_stem().and_then(|s| s.to_str()).unwrap_or("");
    let ext = name.extension().and_then(|e| e.to_str()).unwrap_or("");
    if SENSITIVE_STEMS.contains(&stem) {
        return false;
    }
    if CONFIG_EXTS.contains(&ext) && SENSITIVE_NAME_PARTS.iter().any(|part| stem.contains(part)) {
        return false;
    }
    if ext == "sql" && DUMP_NAME_PARTS.iter().any(|part| stem.contains(part)) {
        return false;
    }
    SOURCE_EXTS.contains(&ext)
}

// ---------- chunking ----------

#[derive(Clone, Copy, PartialEq)]
enum Lang {
    /// Python, GDScript: definitions are found by indentation + keyword.
    Indent,
    /// C-family, Rust, Go, JS/TS, JVM, .NET…: top-level and member definitions.
    Brace,
    /// Config and scripts: fixed windows only.
    Plain,
}

fn lang_of(path: &str) -> Lang {
    let ext = path.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "py" | "pyi" | "gd" => Lang::Indent,
        "toml" | "yaml" | "yml" | "sql" | "sh" | "bash" | "zsh" | "ps1" | "gradle" | "tf" => Lang::Plain,
        _ => Lang::Brace,
    }
}

/// Line starts that open a definition at column 0 in a brace language.
const TOP_LEVEL_STARTS: &[&str] = &[
    "fn ", "pub ", "pub(", "async ", "unsafe ", "impl", "struct ", "enum ", "trait ", "mod ", "macro_rules!",
    "type ", "interface ", "class ", "abstract ", "sealed ", "data ", "object ", "record ", "namespace ",
    "function", "export ", "const ", "let ", "var ", "func ", "fun ", "module ", "static ", "public ",
    "private ", "protected ", "internal ", "describe(", "it(", "test(",
];
/// Member definitions inside an `impl` / class body (indented ≤ 8 columns).
/// Statements inside a function body essentially never start with these.
const NESTED_STARTS: &[&str] = &[
    "fn ", "pub fn ", "pub(crate) fn ", "async fn ", "pub async fn ", "public ", "private ", "protected ",
    "internal ", "override ", "static ", "fun ", "func ", "function ", "async ",
];
const INDENT_STARTS: &[&str] = &["def ", "async def ", "class ", "func ", "static func "];
/// Lines that belong to the definition below them: doc comments, attributes,
/// decorators.
const LEAD_IN_PREFIXES: &[&str] = &["//", "/*", "*", "#", "@", "--"];

fn indent_width(line: &str) -> usize {
    let mut width = 0;
    for c in line.chars() {
        match c {
            ' ' => width += 1,
            '\t' => width += 4,
            _ => break,
        }
    }
    width
}

fn is_definition(lang: Lang, line: &str) -> bool {
    let indent = indent_width(line);
    let t = line.trim_start();
    match lang {
        Lang::Indent => indent <= 4 && INDENT_STARTS.iter().any(|s| t.starts_with(s)),
        Lang::Brace => {
            (indent == 0 && TOP_LEVEL_STARTS.iter().any(|s| t.starts_with(s)))
                || (indent > 0 && indent <= 8 && NESTED_STARTS.iter().any(|s| t.starts_with(s)))
        }
        Lang::Plain => false,
    }
}

fn nonblank(lines: &[&str], start: usize, end: usize) -> usize {
    lines[start..end].iter().filter(|l| !l.trim().is_empty()).count()
}

fn chunk_file(file: &SourceFile, code_aware: bool) -> Vec<Chunk> {
    let lines: Vec<&str> = file.text.lines().collect();
    if lines.is_empty() {
        return Vec::new();
    }
    let lang = if code_aware { lang_of(&file.path) } else { Lang::Plain };
    let defs: Vec<usize> = (0..lines.len()).filter(|&i| is_definition(lang, lines[i])).collect();

    // Cut before each definition, pulling its doc comment / attributes along.
    let mut cuts = vec![0usize];
    for &d in &defs {
        let mut start = d;
        while start > 0 && start - 1 > *cuts.last().unwrap_or(&0) {
            let prev = lines[start - 1].trim_start();
            if !prev.is_empty() && LEAD_IN_PREFIXES.iter().any(|p| prev.starts_with(p)) {
                start -= 1;
            } else {
                break;
            }
        }
        if start > *cuts.last().unwrap_or(&0) {
            cuts.push(start);
        }
    }
    cuts.push(lines.len());

    // Fold tiny segments (imports, one-line constants) into a neighbour.
    let mut segments: Vec<(usize, usize)> = Vec::new();
    for w in cuts.windows(2) {
        let (s, e) = (w[0], w[1]);
        if let Some(last) = segments.last_mut() {
            let small = nonblank(&lines, last.0, last.1) < MIN_CHUNK_LINES
                || nonblank(&lines, s, e) < MIN_CHUNK_LINES;
            if small && e - last.0 <= MAX_CHUNK_LINES {
                last.1 = e;
                continue;
            }
        }
        segments.push((s, e));
    }

    // Long segments become overlapping windows.
    let mut chunks = Vec::new();
    for (s, e) in segments {
        let mut w = s;
        loop {
            let end = (w + MAX_CHUNK_LINES).min(e);
            if nonblank(&lines, w, end) > 0 {
                let signatures = defs
                    .iter()
                    .filter(|&&d| d >= w && d < end)
                    .map(|&d| lines[d].trim().chars().take(160).collect())
                    .collect();
                chunks.push(Chunk {
                    path: file.path.clone(),
                    start_line: w + 1,
                    end_line: end,
                    text: lines[w..end].join("\n"),
                    signatures,
                });
            }
            if end >= e {
                break;
            }
            w = end - WINDOW_OVERLAP;
        }
    }
    chunks
}

// ---------- tokens ----------

const STOP_WORDS: &[&str] = &[
    "the", "an", "and", "or", "of", "to", "in", "on", "for", "is", "it", "be", "by", "as", "at", "this",
    "that", "with", "from", "are", "was", "not", "no", "if", "else", "then", "do", "does", "when", "where",
    "which", "what", "how", "we", "you", "our", "your", "all", "any", "its", "into", "so", "can", "will",
    "after", "before", "over", "up", "out", "only", "one", "each", "const", "let", "var", "fn", "pub",
    "mut", "self", "return", "import", "export", "default", "function", "def", "func", "type", "use", "mod",
    "crate", "super", "src",
];

/// Common code abbreviations folded onto one form, applied to documents and
/// queries alike so "authentication" finds `auth`, "database" finds `db`.
const ABBREVIATIONS: &[(&str, &str)] = &[
    ("authentication", "auth"), ("authenticate", "auth"), ("authorization", "auth"), ("authorize", "auth"),
    ("database", "db"), ("databases", "db"),
    ("configuration", "config"), ("configure", "config"), ("cfg", "config"), ("conf", "config"),
    ("environment", "env"),
    ("err", "error"), ("errors", "error"),
    ("req", "request"), ("msg", "message"), ("pwd", "password"), ("passwd", "password"),
    ("repository", "repo"), ("utils", "util"), ("utility", "util"), ("utilities", "util"),
    ("directory", "dir"), ("directories", "dir"), ("folder", "dir"), ("folders", "dir"),
    ("initialize", "init"), ("initialise", "init"), ("parameter", "param"), ("params", "param"),
    ("argument", "arg"), ("args", "arg"), ("ctx", "context"), ("cb", "callback"), ("btn", "button"),
    ("img", "image"), ("idx", "index"), ("len", "length"), ("tmp", "temp"), ("temporary", "temp"),
    ("email", "mail"), ("emails", "mail"), ("mailer", "mail"),
];

/// Split `rateLimit`, `HTTPServer`, `parse_header` into their words.
fn split_identifier(word: &str) -> Vec<&str> {
    let chars: Vec<(usize, char)> = word.char_indices().collect();
    let mut parts = Vec::new();
    let mut start = 0;
    for i in 1..chars.len() {
        let (idx, c) = chars[i];
        let prev = chars[i - 1].1;
        let next_lower = chars.get(i + 1).is_some_and(|(_, n)| n.is_lowercase());
        let boundary = (prev.is_lowercase() && c.is_uppercase())
            || (prev.is_uppercase() && c.is_uppercase() && next_lower);
        if boundary {
            parts.push(&word[start..idx]);
            start = idx;
        }
    }
    parts.push(&word[start..]);
    parts
}

fn stem(word: &str) -> String {
    let mut w = word.to_string();
    let len = w.chars().count();
    if len > 4 && w.ends_with("ies") {
        w.truncate(w.len() - 3);
        w.push('y');
    } else if len > 4 && ["ches", "shes", "sses", "xes", "zes"].iter().any(|s| w.ends_with(s)) {
        w.truncate(w.len() - 2);
    } else if len > 3 && w.ends_with('s') && !["ss", "us", "is"].iter().any(|s| w.ends_with(s)) {
        w.truncate(w.len() - 1);
    }
    for suffix in ["ing", "ed", "er"] {
        if w.ends_with(suffix) && w.chars().count() >= suffix.len() + 4 {
            w.truncate(w.len() - suffix.len());
            break;
        }
    }
    if w.chars().count() > 4 && w.ends_with('e') {
        w.pop();
    }
    // Truncation stemming: "validation" / "validate" / "validator" meet at
    // "valida". Crude, but symmetric — queries go through the same function.
    w.chars().take(6).collect()
}

fn tokenize(text: &str, code_tokens: bool) -> Vec<String> {
    let mut out = Vec::new();
    for word in text.split(|c: char| !c.is_alphanumeric()) {
        if word.is_empty() {
            continue;
        }
        if !code_tokens {
            out.push(word.to_lowercase());
            continue;
        }
        for part in split_identifier(word) {
            let lower = part.to_lowercase();
            if lower.chars().count() < 2
                || lower.chars().all(|c| c.is_ascii_digit())
                || STOP_WORDS.contains(&lower.as_str())
            {
                continue;
            }
            match ABBREVIATIONS.iter().find(|(from, _)| *from == lower) {
                Some((_, to)) => out.push(stem(to)),
                None => out.push(stem(&lower)),
            }
        }
    }
    out
}

// ---------- BM25 ----------

#[derive(Default)]
struct Bm25 {
    postings: HashMap<String, Vec<(usize, u32)>>,
    doc_len: Vec<u32>,
    avg_len: f64,
}

impl Bm25 {
    fn build(docs: impl Iterator<Item = Vec<String>>) -> Self {
        let mut postings: HashMap<String, Vec<(usize, u32)>> = HashMap::new();
        let mut doc_len = Vec::new();
        for (id, tokens) in docs.enumerate() {
            doc_len.push(tokens.len() as u32);
            let mut tf: HashMap<String, u32> = HashMap::new();
            for t in tokens {
                *tf.entry(t).or_default() += 1;
            }
            for (term, count) in tf {
                postings.entry(term).or_default().push((id, count));
            }
        }
        let total: u64 = doc_len.iter().map(|&l| l as u64).sum();
        let avg_len = if doc_len.is_empty() { 0.0 } else { total as f64 / doc_len.len() as f64 };
        Self { postings, doc_len, avg_len }
    }

    /// Documents with a non-zero score, best first (ties: lower id first).
    fn rank(&self, query: &[String]) -> Vec<(usize, f64)> {
        let n = self.doc_len.len() as f64;
        let mut scores: HashMap<usize, f64> = HashMap::new();
        // Sorted, because the float sums below depend on the order of the terms.
        let mut unique: Vec<&String> = query.iter().collect();
        unique.sort();
        unique.dedup();
        for term in unique {
            let Some(list) = self.postings.get(term) else {
                continue;
            };
            let df = list.len() as f64;
            let idf = (1.0 + (n - df + 0.5) / (df + 0.5)).ln();
            for &(doc, tf) in list {
                let tf = tf as f64;
                let len_norm = if self.avg_len > 0.0 { self.doc_len[doc] as f64 / self.avg_len } else { 1.0 };
                let s = idf * tf * (BM25_K1 + 1.0) / (tf + BM25_K1 * (1.0 - BM25_B + BM25_B * len_norm));
                *scores.entry(doc).or_default() += s;
            }
        }
        let mut ranked: Vec<(usize, f64)> = scores.into_iter().filter(|(_, s)| *s > 0.0).collect();
        ranked.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
        ranked
    }
}

// ---------- index ----------

pub struct CodeIndex {
    chunks: Vec<Chunk>,
    content: Bm25,
    names: Option<Bm25>,
    opts: Options,
    /// The walk stopped at a cap, so this index covers only part of the project.
    pub partial: bool,
}

impl CodeIndex {
    /// Index the project at `dir` with the production settings.
    pub fn build(dir: &Path) -> Self {
        let (files, partial) = collect_sources(dir);
        let mut index = Self::from_files(&files, Options::default());
        index.partial = partial;
        index
    }

    /// An index with nothing in it — used when no model-graded axis runs.
    pub fn empty() -> Self {
        Self::from_files(&[], Options::default())
    }

    pub(crate) fn from_files(files: &[SourceFile], opts: Options) -> Self {
        let chunks: Vec<Chunk> = files.iter().flat_map(|f| chunk_file(f, opts.code_aware_chunks)).collect();
        let content = Bm25::build(chunks.iter().map(|c| tokenize(&c.text, opts.code_tokens)));
        let names = opts.names_ranker.then(|| {
            Bm25::build(chunks.iter().map(|c| {
                let mut t = tokenize(&c.path, opts.code_tokens);
                for sig in &c.signatures {
                    t.extend(tokenize(sig, opts.code_tokens));
                }
                t
            }))
        });
        Self { chunks, content, names, opts, partial: false }
    }

    /// Chunk ids, best first. With the names ranker on, the two rankings are
    /// fused by reciprocal rank: `Σ 1 / (60 + rank)`.
    fn ranked(&self, query: &str) -> Vec<usize> {
        let q = tokenize(query, self.opts.code_tokens);
        let content = self.content.rank(&q);
        let Some(names) = &self.names else {
            return content.into_iter().map(|(id, _)| id).collect();
        };
        let mut fused: HashMap<usize, f64> = HashMap::new();
        for list in [content, names.rank(&q)] {
            for (rank, (id, _)) in list.into_iter().enumerate() {
                *fused.entry(id).or_default() += 1.0 / (RRF_K + rank as f64 + 1.0);
            }
        }
        let mut out: Vec<(usize, f64)> = fused.into_iter().collect();
        out.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
        out.into_iter().map(|(id, _)| id).collect()
    }

    /// The excerpts for one prompt: best chunks first, at most two per file,
    /// no overlapping line ranges, within [`EXCERPT_BUDGET_CHARS`].
    pub fn excerpts(&self, query: &str) -> Vec<Excerpt> {
        let mut picked: Vec<Excerpt> = Vec::new();
        let mut used = 0usize;
        for id in self.ranked(query) {
            if picked.len() >= MAX_EXCERPTS || used >= EXCERPT_BUDGET_CHARS {
                break;
            }
            let c = &self.chunks[id];
            let same_file: Vec<&Excerpt> = picked.iter().filter(|e| e.path == c.path).collect();
            if same_file.len() >= MAX_EXCERPTS_PER_FILE
                || same_file.iter().any(|e| c.start_line <= e.end_line && e.start_line <= c.end_line)
            {
                continue;
            }
            // Three bytes stay free for the "…" marker cap_excerpt may append.
            let room = (EXCERPT_BUDGET_CHARS - used).min(MAX_EXCERPT_CHARS).saturating_sub(3);
            let Some(ex) = cap_excerpt(c, room) else {
                continue;
            };
            used += ex.text.len();
            picked.push(ex);
        }
        picked
    }

    /// Files in the order their best chunk ranks — what the evaluation scores.
    #[cfg(test)]
    fn ranked_files(&self, query: &str) -> Vec<String> {
        let mut seen = HashSet::new();
        self.ranked(query)
            .into_iter()
            .map(|id| self.chunks[id].path.clone())
            .filter(|p| seen.insert(p.clone()))
            .collect()
    }
}

/// Trim a chunk to `room` characters on a line boundary. `None` when not even
/// a useful first line fits.
fn cap_excerpt(c: &Chunk, room: usize) -> Option<Excerpt> {
    if room < 200 {
        return None;
    }
    let config_file = lang_of(&c.path) == Lang::Plain;
    let lines: Vec<&str> = c.text.lines().collect();
    let mut text = String::new();
    let mut end_line = c.start_line - 1;
    let mut in_pem_block = starts_inside_pem_block(&lines);
    let mut after_secret_name = false;
    let mut last_withheld = false;
    for line in lines {
        // Judged first, so neither branch below can show a withheld line. Every
        // line of a PEM block goes, including its short last line.
        in_pem_block = in_pem_block || is_pem_marker(line, "-----BEGIN");
        let withheld = in_pem_block
            || (after_secret_name && line.trim_start().starts_with("value:"))
            || looks_like_credential(line, config_file);
        in_pem_block = in_pem_block && !is_pem_marker(line, "-----END");
        after_secret_name = names_a_secret(line);
        // A run of withheld lines says the same thing once.
        if withheld && last_withheld {
            end_line += 1;
            continue;
        }
        last_withheld = withheld;
        let shown = if withheld { WITHHELD } else { line };
        if text.len() + shown.len() + 1 > room {
            if text.is_empty() {
                // One very long first line: keep a char-safe prefix of it.
                let mut cut = room;
                while !shown.is_char_boundary(cut) {
                    cut -= 1;
                }
                text.push_str(&shown[..cut]);
                text.push('…');
                end_line += 1;
            } else {
                text.push('…');
            }
            break;
        }
        text.push_str(shown);
        text.push('\n');
        end_line += 1;
    }
    let text = text.trim_end().to_string();
    if text.is_empty() {
        return None;
    }
    Some(Excerpt { path: c.path.clone(), start_line: c.start_line, end_line, text })
}

/// A real `-----BEGIN ... -----` line, not code that only mentions the marker.
fn is_pem_marker(line: &str, marker: &str) -> bool {
    line.split_once(marker).is_some_and(|(_, after)| after.contains("-----"))
}

/// A chunk can start in the middle of a block: its end marker then comes first.
fn starts_inside_pem_block(lines: &[&str]) -> bool {
    let position = |marker: &str| lines.iter().position(|l| is_pem_marker(l, marker));
    match (position("-----END"), position("-----BEGIN")) {
        (Some(end), Some(begin)) => end < begin,
        (Some(_), None) => true,
        _ => false,
    }
}

/// `- name: DB_PASSWORD`, whose value sits on the next line in Kubernetes env lists.
fn names_a_secret(line: &str) -> bool {
    let line = line.trim_start().trim_start_matches("- ");
    line.starts_with("name:") && secret_name_end(&line.to_ascii_lowercase()).is_some()
}

const WITHHELD: &str = "[line withheld: looks like a credential]";
const SECRET_WORDS: &[&str] = &[
    "password", "passwort", "passwd", "passphrase", "passcode", "passkey", "pwd", "dbpass", "smtppass", "adminpass",
    "userpass", "secret", "token", "api_key", "api-key", "apikey",
    "private_key", "privatekey", "access_key", "accesskey", "signing_key", "signingkey", "encryption_key",
    "encryptionkey", "credential", "auth_key", "authkey", "authorization",
];
const SECRET_PREFIXES: &[&str] = &[
    "sk_live_", "sk_test_", "rk_live_", "rk_test_", "whsec_", "sk-proj-", "sk-ant-", "ghp_", "gho_", "ghs_", "ghu_",
    "github_pat_", "glpat-", "AKIA", "AIza", "xoxb-", "xoxp-", "xoxa-", "-----BEGIN", "-----END",
];
/// Shortest quoted value that counts right after a secret name. Anywhere else on
/// the line a value has to be longer, because it is less likely to be one.
const MIN_ASSIGNED_VALUE: usize = 6;
const MIN_LOOSE_VALUE: usize = 8;

/// True when a line looks like it carries a literal credential: a secret-ish
/// name assigned a literal value, a well-known key prefix, a password in a URL,
/// or a long key-like blob. Such lines are replaced in excerpts to keep hard-coded
/// keys out of the prompt (and from there out of stored findings and exports).
/// It is a heuristic and will miss some formats, so it leans towards withholding:
/// a false hit costs one line of context. `config_file` also counts plain unquoted
/// words as values, which in code would mostly be identifiers.
fn looks_like_credential(line: &str, config_file: bool) -> bool {
    if SECRET_PREFIXES.iter().any(|p| line.contains(p))
        || has_key_material(line)
        || has_jwt(line)
        || has_url_password(line)
        || has_auth_value(line)
    {
        return true;
    }
    let Some(after_name) = secret_name_end(&line.to_ascii_lowercase()) else {
        return false;
    };
    // Every separator counts: `KEY: &str = "..."`, `f(api_key="...")`, `{ token: "...", a: 1 }`.
    let rest = &line[after_name..];
    rest.match_indices([':', '=']).any(|(i, _)| is_secret_value(&rest[i + 1..], config_file)) || has_quoted_value(rest)
}

/// Where the first secret-ish name on an already lowercased line ends.
fn secret_name_end(lower: &str) -> Option<usize> {
    let word = SECRET_WORDS.iter().filter_map(|w| lower.find(w).map(|i| i + w.len())).min();
    // `pass` counts only as a whole word, unlike the `pass` in `bypass` or `compass`.
    // A digit may follow: `DB_PASS2`.
    let bytes = lower.as_bytes();
    let bare = lower.match_indices("pass").map(|(i, _)| i).find(|&i| {
        let open = i == 0 || !bytes[i - 1].is_ascii_alphanumeric();
        open && !bytes.get(i + 4).is_some_and(|b| b.is_ascii_alphabetic())
    });
    [word, bare.map(|i| i + 4)].into_iter().flatten().min()
}

/// `Authorization: Bearer abc...` as one string, `curl -u user:password`, or a flag
/// with its value as the next word.
fn has_auth_value(line: &str) -> bool {
    let words: Vec<&str> =
        line.split(|c: char| c.is_whitespace() || matches!(c, '"' | '\'' | '`')).filter(|w| !w.is_empty()).collect();
    words.windows(2).any(|pair| match pair[0].to_ascii_lowercase().as_str() {
        "bearer" | "basic" => looks_generated(pair[1]),
        "-u" | "--user" => {
            pair[1].split_once(':').is_some_and(|(_, password)| is_literal_value(password, MIN_ASSIGNED_VALUE))
        }
        "--password" | "--token" | "--api-key" => {
            !pair[1].starts_with('-') && is_literal_value(pair[1], MIN_ASSIGNED_VALUE)
        }
        _ => false,
    })
}

/// Mixed enough to be a generated value rather than the next word of a sentence.
fn looks_generated(word: &str) -> bool {
    let has = |test: fn(&char) -> bool| word.chars().any(|c| test(&c));
    word.chars().count() >= MIN_LOOSE_VALUE
        && !word.contains(['$', '{', '}', '<', '>', '(', ')'])
        && (has(char::is_ascii_digit) || (has(char::is_ascii_uppercase) && has(char::is_ascii_lowercase)))
}

/// No separator at all: `define('DB_PASSWORD', '...')`, `setPassword("...")`,
/// `getenv("JWT_SECRET", "...")`. Any quoted word after the name counts as a value.
fn has_quoted_value(after_name: &str) -> bool {
    // Past the rest of the name (`_pass` also matches inside `DB_PASSWORD`) and its closing quote.
    let name_end = after_name.trim_start_matches(|c: char| c.is_ascii_alphanumeric() || c == '_');
    let mut rest = name_end.trim_start_matches(['"', '\'', '`']);
    while let Some(open) = rest.find(['"', '\'', '`']) {
        let quote = &rest[open..open + 1];
        let after_open = &rest[open + 1..];
        let Some(close) = after_open.find(quote) else {
            return false;
        };
        let literal = &after_open[..close];
        // `from "../lib/auth"`, `require("../lib/auth")`: a module path, not a value.
        let names_a_module = ["from", "import", "require("].iter().any(|k| rest[..open].trim_end().ends_with(k));
        if !names_a_module && is_literal_value(literal, MIN_LOOSE_VALUE) && !literal.contains(char::is_whitespace) {
            return true;
        }
        rest = &after_open[close + 1..];
    }
    false
}

/// Long enough to be a value, not a reference, and not just the name of the
/// thing, as in `type="password"`.
fn is_literal_value(literal: &str, min_chars: usize) -> bool {
    literal.chars().count() >= min_chars
        && !is_reference(literal)
        && !SECRET_WORDS.iter().any(|word| literal.eq_ignore_ascii_case(word))
}

/// `$NAME`, `$db_password`, `$env:KEY`, `${X}`, `$(cmd)`, `{{ x }}` or `<%= x %>`.
/// A `$` alone proves nothing: generated passwords and bcrypt hashes are full of
/// them, so a mixed-case name with a digit counts as a value.
fn is_reference(literal: &str) -> bool {
    let variable = literal.strip_prefix("$env:").or(literal.strip_prefix('$')).is_some_and(|name| {
        let identifier = !name.is_empty() && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
        identifier && (!name.contains(|c: char| c.is_ascii_digit()) || name == name.to_ascii_uppercase())
    });
    variable || ["${", "$(", "{{", "<%"].iter().any(|reference| literal.contains(reference))
}

/// Does the text after a separator start with a literal, rather than an
/// expression, a type or an environment reference?
fn is_secret_value(value: &str, config_file: bool) -> bool {
    let value = value.trim_start().trim_start_matches(['=', '>']).trim_start();
    let mut chars = value.chars();
    if let Some(quote @ ('"' | '\'' | '`')) = chars.next() {
        return is_literal_value(chars.as_str().split(quote).next().unwrap_or(""), MIN_ASSIGNED_VALUE);
    }
    let word = value.split(|c: char| c.is_whitespace() || matches!(c, ',' | ';' | ')' | '}' | ']')).next();
    let word = word.unwrap_or("");
    if config_file {
        return is_literal_value(word, MIN_ASSIGNED_VALUE);
    }
    // In code, any of these means an expression or a reference.
    word.contains(|c: char| c.is_ascii_digit())
        && word.chars().count() >= MIN_LOOSE_VALUE
        && !word.contains(['(', ')', '$', '{', '}', '[', ']', '<', '>', '&'])
}

/// A JWT anywhere on the line, also right after `KEY=` or `?token=`. The boundary
/// check keeps words like `keyJson` out.
fn has_jwt(line: &str) -> bool {
    let bytes = line.as_bytes();
    line.match_indices("eyJ").any(|(i, _)| {
        let open = i == 0 || !bytes[i - 1].is_ascii_alphanumeric();
        let run = bytes[i..].iter().take_while(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.')).count();
        open && run >= 20
    })
}

/// A long unbroken run of base64 or hex characters anywhere on the line: a line
/// of a PEM block, a bare token, `client-key-data: LS0t...`. Needing a digit keeps
/// `-----` dividers and plain paths out.
fn has_key_material(line: &str) -> bool {
    line.split(|c: char| c.is_whitespace() || matches!(c, '"' | '\'' | '`' | ',' | ';' | ':')).any(|token| {
        let t = token.strip_suffix("\\n").unwrap_or(token);
        t.len() >= 40
            && t.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'/' | b'=' | b'_' | b'-'))
            && t.bytes().any(|b| b.is_ascii_digit())
    })
}

/// `scheme://user:password@host`, or a long token as the user: `https://token@host`.
fn has_url_password(line: &str) -> bool {
    line.match_indices("://").any(|(i, _)| {
        let authority = line[i + 3..].split(['/', ' ', '"', '\'', '`']).next().unwrap_or("");
        authority.rsplit_once('@').is_some_and(|(userinfo, _)| userinfo.contains(':') || userinfo.len() >= 16)
    })
}

/// The prompt section for a set of excerpts.
pub fn render_excerpts(excerpts: &[Excerpt]) -> String {
    if excerpts.is_empty() {
        return "Source excerpts: none for this check. That says nothing about what the project contains.".into();
    }
    let mut out = String::from(
        "Source excerpts (picked on this machine by keyword ranking for this check; partial, not the whole project):\n",
    );
    for e in excerpts {
        out.push_str(&format!("\n--- {} (lines {}-{}) ---\n{}\n", e.path, e.start_line, e.end_line, e.text));
    }
    out
}

/// Distinct file paths of a set of excerpts, in order.
pub fn excerpt_files(excerpts: &[Excerpt]) -> Vec<String> {
    let mut seen = HashSet::new();
    excerpts.iter().map(|e| e.path.clone()).filter(|p| seen.insert(p.clone())).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::paths::testing::{symlink_dir, TmpDir};

    fn src(path: &str, text: &str) -> SourceFile {
        SourceFile { path: path.into(), text: text.into() }
    }

    #[test]
    fn identifiers_split_into_words() {
        assert_eq!(split_identifier("sendWelcomeEmail"), vec!["send", "Welcome", "Email"]);
        assert_eq!(split_identifier("HTTPServer"), vec!["HTTP", "Server"]);
        assert_eq!(split_identifier("plain"), vec!["plain"]);
        let t = tokenize("fn parse_header(rateLimit: u32)", true);
        assert_eq!(t, vec!["pars", "head", "rate", "limit", "u32"]);
    }

    #[test]
    fn stemming_and_abbreviations_meet_in_the_middle() {
        assert_eq!(tokenize("hashed hashing hashes", true), vec!["hash", "hash", "hash"]);
        assert_eq!(tokenize("validation validate validator", true), vec!["valida"; 3]);
        assert_eq!(tokenize("authentication", true), vec!["auth"]);
        assert_eq!(tokenize("Database DB", true), vec!["db", "db"]);
        // An abbreviation must land on the same token as its spelled-out form.
        for (short, long) in [("req", "request"), ("pwd", "password"), ("msg", "message"), ("ctx", "context")] {
            assert_eq!(tokenize(short, true), tokenize(long, true), "{short}");
        }
        // The plain tokenizer is what the evaluation's baseline uses.
        assert_eq!(tokenize("sendWelcomeEmail now", false), vec!["sendwelcomeemail", "now"]);
    }

    #[test]
    fn chunks_follow_definitions_and_carry_their_doc_comments() {
        let mut text = String::from("use std::fs;\n\n");
        for name in ["alpha", "beta"] {
            text.push_str(&format!("/// Does {name}.\n#[inline]\nfn {name}() {{\n"));
            for i in 0..8 {
                text.push_str(&format!("    let x{i} = {i};\n"));
            }
            text.push_str("}\n\n");
        }
        let chunks = chunk_file(&src("lib.rs", &text), true);
        assert_eq!(chunks.len(), 2, "{chunks:?}");
        assert!(chunks[0].text.contains("fn alpha"));
        assert!(!chunks[0].text.contains("fn beta"));
        assert!(chunks[1].text.starts_with("/// Does beta."), "doc comment stays with its fn: {:?}", chunks[1].text);
        assert_eq!(chunks[1].signatures, vec!["fn beta() {"]);
    }

    #[test]
    fn python_methods_split_and_decorators_stay_attached() {
        let body: String = (0..7).map(|i| format!("        v{i} = {i}\n")).collect();
        let text = format!("class Job:\n    @property\n    def a(self):\n{body}\n    def b(self):\n{body}");
        let chunks = chunk_file(&src("jobs.py", &text), true);
        assert!(chunks.iter().any(|c| c.text.contains("@property\n    def a")), "{chunks:?}");
        assert!(chunks.iter().any(|c| c.signatures.contains(&"def b(self):".to_string())));
    }

    #[test]
    fn long_files_become_overlapping_windows() {
        let text: String = (0..150).map(|i| format!("line {i}\n")).collect();
        let chunks = chunk_file(&src("data.sql", &text), true);
        assert_eq!(chunks.len(), 3);
        assert_eq!((chunks[0].start_line, chunks[0].end_line), (1, 60));
        assert_eq!((chunks[1].start_line, chunks[1].end_line), (51, 110));
        assert_eq!(chunks[2].end_line, 150);
    }

    #[test]
    fn excerpts_respect_budget_and_per_file_cap() {
        let mut files = Vec::new();
        for f in 0..4 {
            let mut text = String::new();
            for d in 0..4 {
                text.push_str(&format!("export function upload{f}x{d}() {{\n"));
                for i in 0..20 {
                    text.push_str(&format!("  const part{i} = await fetch('/upload/{f}/{d}/{i}');\n"));
                }
                text.push_str("}\n");
            }
            files.push(src(&format!("src/file{f}.ts"), &text));
        }
        let index = CodeIndex::from_files(&files, Options::default());
        let ex = index.excerpts("upload fetch");
        assert!(!ex.is_empty());
        assert!(ex.len() <= MAX_EXCERPTS);
        let total: usize = ex.iter().map(|e| e.text.len()).sum();
        assert!(total <= EXCERPT_BUDGET_CHARS, "{total} chars");
        for f in excerpt_files(&ex) {
            assert!(ex.iter().filter(|e| e.path == f).count() <= MAX_EXCERPTS_PER_FILE);
        }
        assert!(ex.iter().all(|e| e.text.len() <= MAX_EXCERPT_CHARS + 4));
    }

    #[test]
    fn credential_lines_are_withheld_from_excerpts() {
        for bad in [
            "const apiKey = \"abcd1234efgh5678\";",
            "  password: \"hunter2hunter2\"",
            "STRIPE = 'sk_live_abcdefghijkl'", // product-check: ok (invented test value)
            "-----BEGIN RSA PRIVATE KEY-----", // product-check: ok (invented test value)
            "-----END RSA PRIVATE KEY-----",
            // Typed declarations, keyword arguments, inline objects.
            "const API_KEY: &str = \"abcd1234efgh5678\";",
            "const apiKey: string = \"abcd1234efgh5678\";",
            "client = Client(api_key=\"abcd1234efgh5678\")",
            "{ name: \"x\", token: \"abcd1234efgh5678\" }",
            // Unquoted values and trailing comments.
            "export DB_PASSWORD=s3cr3t-value-123",
            "POSTGRES_PASSWORD: hunter2hunter2",
            "password = \"abc123def\" # prod",
            // A password in a URL, without any secret-ish name.
            "DATABASE_URL=postgres://app:hunter2@db.example.com/main",
            // The body of a PEM block, line by line.
            "MIIEowIBAAKCAQEAu1SU1LfVLPHCozMxH2Mo4lgOEePzNm0tRgeLezV6ffAt0gun",
            "\"MIIEowIBAAKCAQEAu1SU1LfVLPHCozMxH2Mo4lgOEePzNm0tRgeLezV6ffAt0gun\\n\" +",
            // Key material behind a name, as in a kubeconfig.
            "client-key-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUM=",
            // A name and a value with no separator between them.
            "define('DB_PASSWORD', 'abcd1234efgh');",
            "conn.setPassword(\"abcd1234efgh\");",
            "ALTER ROLE app WITH PASSWORD 'abcd1234efgh';",
            "const secret = process.env.JWT_SECRET || \"abcd1234efgh\";",
            // Generated passwords use the characters a reference would.
            "password = \"Fake$Pass9word12\"",
            "password = \"Fake(Pass)<9>word\"",
            // Short names and other well-known formats.
            "DB_PASS=s3cr3t-value-123",
            "Authorization: \"Bearer abcd1234efgh\"",
            "key = \"sk-proj-abc\"",
            "secretless = whsec_abc",
            "glpat-abc",
            "AIzaabc",
            "pass: hunter2hunter2",
            "dbpass = \"abcd1234efgh\"",
            "const privateKey = \"abcd1234efgh5678\";",
            "const accessKey = \"abcd1234efgh5678\";",
            "jwt = eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc", // product-check: ok (invented test value)
            // Short values, and values that only look like a reference.
            "password = \"hunter2\"",
            "password: \"admin1\"",
            "password = \"$ecretPass9\"",
            "password_hash = \"$2b$12$abcdefghijklmnopqrstuu\"",
            // Header values in one string, and values on a command line.
            "-H \"Authorization: Bearer abcd1234efgh\" \\",
            "Authorization: Basic dXNlcjpwYXNz",
            "curl -u admin:abcd1234efgh https://api.example.com",
            "git clone https://abcd1234efgh5678@github.com/a/b.git",
            // A JWT with no space before it.
            "SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.fakeSig123", // product-check: ok (invented test value)
            "Cookie: session=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.fakeSig123", // product-check: ok (invented test value)
            "const u = \"https://x.test/cb?token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.fakeSig123&user=1\";", // product-check: ok (invented test value)
            // A value on a line that also names a module.
            "const token = require('jsonwebtoken').sign(claims, 'hunter2hunter2');",
            "require(token.equals(\"hunter2hunter2\"))",
            "from users where api_key in ('abcd1234efgh')",
            "import x; setPassword(\"hunter2hunter2\")",
            // More forms of `pass`.
            "DB_PASS2 = \"abcd1234efgh\"",
            "wifi_passkey: \"abcd1234efgh\"",
            "user_passcode = \"abcd1234\"",
            "DB_PASSWORT = \"abcd1234efgh\"",
            "const smtpPass = \"abcd1234efgh\";",
            // Long flags.
            "curl --user admin:abcd1234efgh https://x.test",
            "docker login --password abcd1234efgh",
            "tool --token abcd1234efgh",
        ] {
            assert!(looks_like_credential(bad, false), "{bad}");
        }
        for ok in [
            "const hash = await bcrypt.hash(password, 12);",
            "password: string;",
            "password: Option<String>,",
            "const token = req.headers.authorization;",
            "const token = process.env.API_TOKEN;",
            "if (!password) throw new Error('missing');",
            "DB_PASSWORD=${DB_PASSWORD}",
            "password: \"\",",
            "// ----------------------------------------------------",
            "const url = \"https://example.com/a:b@c\";",
            "src/components/dashboard/widgets/charts/index",
            // References, not values.
            "PGPASSWORD=\"$DB_PASSWORD\"",
            "password: \"${DB_PASSWORD}\"",
            "token: \"{{ secrets.DEPLOY_TOKEN }}\"",
            "API_KEY=\"$(cat key.txt)\"",
            "db.run(\"UPDATE users SET password = $1 WHERE id = $2\");",
            // Prose around the word.
            "// the user's password isn't stored here, it's hashed",
            "throw new Error('the password is too short');",
            // A module path, a name that only contains the letters, the word itself.
            "import { token } from \"../lib/auth\";",
            "const token = require(\"../lib/auth\");",
            "const keyJson = load();",
            "const compass = bypass(\"northwest\");",
            "<input type=\"password\" name=\"password\" />",
            // Near misses for the header and command line rules.
            "headers: { Authorization: `Bearer ${token}` }",
            "// Bearer authentication is required here",
            "docker run -u 1000:1000 app",
            "git clone ssh://git@github.com/a/b.git",
            "tool --password --verbose",
            "tool --token \"$DEPLOY_TOKEN\"",
            // Lowercase shell variables and PowerShell.
            "PGPASSWORD=\"$db_password\"",
            "password = \"$env:DB_PASSWORD\"",
        ] {
            assert!(!looks_like_credential(ok, false), "{ok}");
        }
        // An unquoted word counts as a value in config files, not in code.
        assert!(looks_like_credential("POSTGRES_PASSWORD: correcthorsebattery", true));
        assert!(looks_like_credential("POSTGRES_PASSWORD: hunter2", true));
        assert!(looks_like_credential("DB_PASSWORD=Fake$Pass9word12", true));
        assert!(!looks_like_credential("password: ${DB_PASSWORD}", true));
        assert!(!looks_like_credential("password: PasswordValue,", false));
        let c = Chunk {
            path: "deploy.sh".into(),
            start_line: 1,
            end_line: 60,
            text: "export DB_PASSWORD=\"s3cr3t-value-123\"\n".repeat(20) + &"echo done\n".repeat(40),
            signatures: vec![],
        };
        let ex = cap_excerpt(&c, 1500).expect("excerpt");
        assert!(!ex.text.contains("s3cr3t"));
        assert!(ex.text.contains("withheld"));
    }

    fn chunk(path: &str, text: String) -> Chunk {
        Chunk { path: path.into(), start_line: 1, end_line: 60, text, signatures: vec![] }
    }

    #[test]
    fn a_whole_pem_block_stays_out_of_an_excerpt() {
        let body = "MIIEowIBAAKCAQEAu1SU1LfVLPHCozMxH2Mo4lgOEePzNm0tRgeLezV6ffAt0gun";
        let text = format!("key: |\n  -----BEGIN RSA PRIVATE KEY-----\n  {body}\n  {body}\n  shortend==\n  -----END RSA PRIVATE KEY-----\nname: kept\n"); // product-check: ok (invented test value)
        let ex = cap_excerpt(&chunk("deploy.yaml", text), 1500).expect("excerpt");
        assert!(!ex.text.contains("MIIE"), "{}", ex.text);
        assert!(!ex.text.contains("shortend"), "{}", ex.text);
        assert!(ex.text.contains("name: kept"), "{}", ex.text);
    }

    #[test]
    fn a_pem_block_cut_by_the_chunk_start_stays_out_too() {
        let text = "  shortend==\n  -----END RSA PRIVATE KEY-----\nname: kept\n".to_string();
        let ex = cap_excerpt(&chunk("deploy.yaml", text), 1500).expect("excerpt");
        assert!(!ex.text.contains("shortend"), "{}", ex.text);
        assert!(ex.text.contains("name: kept"), "{}", ex.text);
    }

    #[test]
    fn code_that_mentions_a_pem_marker_loses_only_that_line() {
        let text = "if (pem.startsWith(\"-----BEGIN\")) {\n  parse(pem);\n}\n".to_string();
        let ex = cap_excerpt(&chunk("pem.ts", text), 1500).expect("excerpt");
        assert!(ex.text.contains("parse(pem);"), "{}", ex.text);
    }

    #[test]
    fn a_value_under_a_secret_name_stays_out() {
        let text = "env:\n  - name: DB_PASSWORD\n    value: \"s3cr3t-value-123\"\n  - name: LOG_LEVEL\n    value: debug\n";
        let ex = cap_excerpt(&chunk("deploy.yaml", text.to_string()), 1500).expect("excerpt");
        assert!(!ex.text.contains("s3cr3t"), "{}", ex.text);
        assert!(ex.text.contains("value: debug"), "{}", ex.text);
    }

    #[test]
    fn a_run_of_withheld_lines_is_shown_once() {
        let text = "password = \"hunter2hunter2\"\n".repeat(5) + "name: kept\n";
        let ex = cap_excerpt(&chunk("a.yaml", text), 1500).expect("excerpt");
        assert_eq!(ex.text.matches(WITHHELD).count(), 1, "{}", ex.text);
        assert!(ex.text.contains("name: kept"), "{}", ex.text);
        assert_eq!(ex.end_line, 6);
    }

    #[test]
    fn files_named_like_credentials_or_dumps_stay_out() {
        for name in ["secrets.yml", "credentials.yaml", "secrets.py", "local_settings.py", "db-passwords.toml"] {
            assert!(!is_source_name(name), "{name}");
        }
        for name in ["dump.sql", "db_backup.sql"] {
            assert!(!is_source_name(name), "{name}");
        }
        for name in ["main.rs", "schema.sql", "auth.ts", "ForgotPassword.tsx", "password_reset.py", "useCredentials.ts"] {
            assert!(is_source_name(name), "{name}");
        }
    }

    #[test]
    fn a_very_long_first_line_is_filtered_too_and_keeps_to_the_budget() {
        let secret = format!("\"private_key\": \"{}\"", "x".repeat(4000));
        let ex = cap_excerpt(&chunk("sa.yaml", secret), 1497).expect("excerpt");
        assert_eq!(ex.text, WITHHELD);
        // Multi-byte text: the cap counts bytes, and the cut stays on a char boundary.
        let ex = cap_excerpt(&chunk("a.ts", "字".repeat(4000)), 1497).expect("excerpt");
        assert!(ex.text.len() <= 1500, "{}", ex.text.len());
    }

    #[test]
    fn withheld_lines_count_against_the_budget() {
        let ex = cap_excerpt(&chunk("a.yaml", "-----END KEY-----\n".repeat(200)), 1000).expect("excerpt");
        assert!(ex.text.len() <= 1003, "{}", ex.text.len());
    }

    #[test]
    fn hitting_a_cap_marks_the_index_partial() {
        let base = PathBuf::from(".");
        let walk = |out: Vec<SourceFile>, bytes: usize, entries: usize| {
            Walk { base: &base, out, seen: HashSet::new(), bytes, entries }.full()
        };
        assert!(!walk(vec![src("a.ts", "x"); 3], 3, 3));
        assert!(walk(vec![src("a.ts", "x"); MAX_FILES], 0, 0));
        assert!(walk(Vec::new(), MAX_TOTAL_BYTES, 0));
        assert!(walk(Vec::new(), 0, MAX_ENTRIES));
    }

    #[test]
    fn nothing_matching_means_no_excerpts() {
        let index = CodeIndex::from_files(&[src("a.rs", "fn main() {}\n")], Options::default());
        assert!(index.excerpts("kubernetes helm chart").is_empty());
        assert!(render_excerpts(&[]).contains("none"));
        assert!(CodeIndex::empty().excerpts(MISSING_QUERY).is_empty());
    }

    #[test]
    fn walker_skips_dependencies_build_output_dotfiles_and_binaries() {
        let tmp = TmpDir::new("retrieve-walk");
        let root = tmp.dir("proj");
        tmp.file("proj/src/main.ts", "export function main() { return 1; }\n");
        tmp.file("proj/node_modules/lib/index.js", "module.exports = 1;\n");
        tmp.file("proj/dist/app.js", "console.log(1);\n");
        tmp.file("proj/.env", "SECRET=1\n");
        tmp.file("proj/.github/workflows/ci.yml", "on: push\n");
        tmp.file("proj/README.md", "# readme\n");
        tmp.file("proj/pnpm-lock.yaml", "lockfileVersion: 9\n");
        tmp.file("proj/web/app.min.js", "var a=1;\n");
        tmp.file("proj/img.ts", "binary\0data\n");
        tmp.file("proj/bundle.ts", &format!("{}\n", "x".repeat(5000)));
        tmp.file("proj/k8s/secrets/prod.yaml", "password: hunter2\n");
        let found: Vec<String> = collect_sources(&root).0.into_iter().map(|f| f.path).collect();
        assert_eq!(found, vec!["src/main.ts".to_string()]);
    }

    /// Same escape the other walkers guard against: a link inside the project
    /// pointing at a folder outside must not put that folder's code in a prompt.
    #[test]
    fn walker_does_not_follow_a_link_out_of_the_project() {
        let tmp = TmpDir::new("retrieve-escape");
        let project = tmp.dir("project");
        tmp.file("project/main.py", "def main():\n    pass\n");
        let outside = tmp.dir("outside");
        tmp.file("outside/secret.py", "API_KEY = 'do-not-read'\n");
        if symlink_dir(&outside, &project.join("linked")).is_none() {
            eprintln!("skipping: platform refused to create a directory symlink");
            return;
        }
        let found: Vec<String> = collect_sources(&project).0.into_iter().map(|f| f.path).collect();
        assert_eq!(found, vec!["main.py".to_string()]);
    }

    #[test]
    fn a_link_cannot_pull_a_skipped_folder_in_under_another_name() {
        let tmp = TmpDir::new("retrieve-link-skip");
        let project = tmp.dir("project");
        tmp.file("project/main.py", "def main():\n    pass\n");
        tmp.file("project/.secrets/keys.py", "KEY = 1\n");
        tmp.file("project/node_modules/lib/index.ts", "export const n = 1;\n");
        if symlink_dir(&project.join(".secrets"), &project.join("conf")).is_none()
            || symlink_dir(&project.join("node_modules"), &project.join("libs")).is_none()
        {
            eprintln!("skipping: platform refused to create a directory symlink");
            return;
        }
        let found: Vec<String> = collect_sources(&project).0.into_iter().map(|f| f.path).collect();
        assert_eq!(found, vec!["main.py".to_string()]);
    }

    // ---------- offline evaluation ----------

    struct Scores {
        recall_at_5: f64,
        mrr: f64,
        in_prompt: f64,
    }

    fn query_text(case: &serde_json::Value) -> String {
        match case.get("axis").and_then(|a| a.as_str()) {
            Some("missing") => MISSING_QUERY.into(),
            Some("feature") => FEATURE_QUERY.into(),
            Some("bloat") => BLOAT_QUERY.into(),
            Some(other) => panic!("unknown axis {other}"),
            None => case["query"].as_str().expect("query").into(),
        }
    }

    /// `ranked` = files in rank order; `prompt` = files that made it into the
    /// excerpts the model would actually see.
    fn score(cases: &[serde_json::Value], run: impl Fn(&str) -> (Vec<String>, Vec<String>)) -> Scores {
        let (mut recall, mut mrr, mut in_prompt) = (0.0, 0.0, 0.0);
        for case in cases {
            let expected: Vec<String> =
                case["expected"].as_array().expect("expected").iter().map(|v| v.as_str().unwrap().to_string()).collect();
            let (ranked, prompt) = run(&query_text(case));
            let top5: HashSet<&String> = ranked.iter().take(5).collect();
            recall += expected.iter().filter(|e| top5.contains(e)).count() as f64 / expected.len() as f64;
            in_prompt += expected.iter().filter(|e| prompt.contains(e)).count() as f64 / expected.len() as f64;
            if let Some(pos) = ranked.iter().position(|f| expected.contains(f)) {
                mrr += 1.0 / (pos as f64 + 1.0);
            }
        }
        let n = cases.len() as f64;
        Scores { recall_at_5: recall / n, mrr: mrr / n, in_prompt: in_prompt / n }
    }

    /// Scores the shipped retrieval and each ablation on the fixture project.
    /// `cargo test retrieval_eval -- --nocapture` prints the table.
    #[test]
    fn retrieval_eval() {
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("testdata").join("retrieval-eval");
        let spec: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(root.join("queries.json")).expect("queries.json"))
                .expect("valid json");
        let cases = spec["cases"].as_array().expect("cases").clone();
        let (files, _) = collect_sources(&root.join("notes-hub"));
        assert!(files.len() >= 20, "fixture project not found or incomplete: {} files", files.len());

        // Today's prompts carry README + manifest and no source file at all.
        let today = score(&cases, |_| (Vec::new(), Vec::new()));
        let variants = [
            ("plain BM25, whole-file windows", Options { code_aware_chunks: false, code_tokens: false, names_ranker: false }),
            ("+ identifier-aware tokens", Options { code_aware_chunks: false, code_tokens: true, names_ranker: false }),
            ("+ code-aware chunks", Options { code_aware_chunks: true, code_tokens: true, names_ranker: false }),
            ("+ path/signature ranker, RRF (shipped)", Options::default()),
        ];
        println!("\nretrieval eval: {} files, {} cases", files.len(), cases.len());
        println!("{:<42} {:>9} {:>6} {:>10}", "variant", "recall@5", "MRR", "in-prompt");
        println!("{:<42} {:>9.2} {:>6.2} {:>10.2}", "today (no source in prompt)", today.recall_at_5, today.mrr, today.in_prompt);
        let mut results = Vec::new();
        for (label, opts) in variants {
            let index = CodeIndex::from_files(&files, opts);
            let s = score(&cases, |q| (index.ranked_files(q), excerpt_files(&index.excerpts(q))));
            println!("{label:<42} {:>9.2} {:>6.2} {:>10.2}", s.recall_at_5, s.mrr, s.in_prompt);
            results.push(s);
        }
        let plain = &results[0];
        let shipped = &results[results.len() - 1];
        // Regression guard: the shipped configuration must keep beating the
        // plain baseline and stay above the level measured when it landed.
        assert!(shipped.recall_at_5 >= plain.recall_at_5, "shipped recall fell below plain BM25");
        assert!(shipped.mrr >= plain.mrr, "shipped MRR fell below plain BM25");
        assert!(shipped.recall_at_5 >= 0.80, "recall@5 regressed: {:.2}", shipped.recall_at_5);
        assert!(shipped.mrr >= 0.80, "MRR regressed: {:.2}", shipped.mrr);
    }
}
