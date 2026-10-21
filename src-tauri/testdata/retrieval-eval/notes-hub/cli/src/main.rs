//! `notes-import`: bulk-loads a directory of Markdown files into notes-hub.

mod frontmatter;

use std::fs;
use std::path::{Path, PathBuf};

struct ImportedNote {
    title: String,
    tags: Vec<String>,
    body: String,
}

fn collect_markdown(dir: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    for entry in fs::read_dir(dir).expect("readable folder").flatten() {
        let path = entry.path();
        if path.is_dir() {
            out.extend(collect_markdown(&path));
        } else if path.extension().and_then(|e| e.to_str()) == Some("md") {
            out.push(path);
        }
    }
    out
}

fn import_file(path: &Path) -> ImportedNote {
    let text = fs::read_to_string(path).expect("utf-8 markdown");
    let (meta, body) = frontmatter::split(&text);
    ImportedNote {
        title: meta.title.unwrap_or_else(|| path.file_stem().unwrap().to_string_lossy().into_owned()),
        tags: meta.tags,
        body: body.to_string(),
    }
}

fn main() {
    let folder = std::env::args().nth(1).expect("usage: notes-import <folder>");
    let files = collect_markdown(Path::new(&folder));
    for file in &files {
        let note = import_file(file);
        println!("{} [{}] {} bytes", note.title, note.tags.join(", "), note.body.len());
    }
    println!("imported {} notes", files.len());
}
