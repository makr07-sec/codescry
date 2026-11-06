//! Minimal YAML front matter reader: the block between two `---` lines at the
//! top of a Markdown file. Only `title:` and `tags:` are understood.

#[derive(Default)]
pub struct Meta {
    pub title: Option<String>,
    pub tags: Vec<String>,
}

pub fn split(text: &str) -> (Meta, &str) {
    let Some(rest) = text.strip_prefix("---\n") else {
        return (Meta::default(), text);
    };
    let Some(end) = rest.find("\n---\n") else {
        return (Meta::default(), text);
    };
    let header = &rest[..end];
    let body = &rest[end + 5..];
    (parse_header(header), body)
}

fn parse_header(header: &str) -> Meta {
    let mut meta = Meta::default();
    for line in header.lines() {
        if let Some(value) = line.strip_prefix("title:") {
            meta.title = Some(value.trim().trim_matches('"').to_string());
        } else if let Some(value) = line.strip_prefix("tags:") {
            meta.tags = value
                .trim()
                .trim_start_matches('[')
                .trim_end_matches(']')
                .split(',')
                .map(|t| t.trim().to_string())
                .filter(|t| !t.is_empty())
                .collect();
        }
    }
    meta
}
