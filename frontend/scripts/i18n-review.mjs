#!/usr/bin/env node
/**
 * Lists every English/German text pair as a Markdown table, so a person can
 * read the German before it goes live (fleet method, app-template
 * docs/I18N.md, "Proofreading").
 *
 *   npm run i18n:review -- [output.md] [--app "Name"]
 *
 * Codescry keeps its texts in three shapes, all read here:
 *   - the app: src/i18n/en.ts and de.ts, paired by their place in the object;
 *   - the Rust side: tr("English", "Deutsch") and trf!(…) in src-tauri/src;
 *   - the website: data-de attributes in the pages, tr() calls in src/landing.
 * The guide and the requirements are whole documents (docs/*.de.md) and are
 * only linked. Without an output path the table is printed.
 *
 * The table's header and instructions are German: the reader is the owner.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import ts from "typescript";

const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = join(FRONTEND, "..");

const args = process.argv.slice(2);
const appIndex = args.indexOf("--app");
const appName = appIndex >= 0 ? args[appIndex + 1] : "Codescry";
const output = args.find((arg, i) => !arg.startsWith("--") && (appIndex < 0 || i !== appIndex + 1));

const rel = (path) => relative(ROOT, path).split(sep).join("/");
const read = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

function parse(path) {
  const kind = path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true, kind);
}

const lineOf = (file, node) => file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;

/** A value as a person reads it: strings as they are, code kept short. */
function shown(node, file) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return [node.head.text, ...node.templateSpans.map((s) => `{${s.expression.getText(file)}}${s.literal.text}`)].join("");
  }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) return shown(node.expression, file);
  if (ts.isArrowFunction(node)) return shown(node.body, file);
  return node.getText(file);
}

/** Every text of a dictionary object, by its path ("settings.groups.0"). */
function dictionary(path, name) {
  const file = parse(path);
  const texts = new Map();
  const walk = (node, at) => {
    if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node)) return walk(node.expression, at);
    if (ts.isObjectLiteralExpression(node)) {
      for (const property of node.properties) {
        if (!ts.isPropertyAssignment(property) && !ts.isShorthandPropertyAssignment(property)) continue;
        const key = property.name.getText(file).replace(/^["']|["']$/g, "");
        walk(ts.isShorthandPropertyAssignment(property) ? property.name : property.initializer, at ? `${at}.${key}` : key);
      }
      return;
    }
    if (ts.isArrayLiteralExpression(node)) {
      node.elements.forEach((element, i) => walk(element, `${at}.${i}`));
      return;
    }
    texts.set(at, { text: shown(node, file), line: lineOf(file, node) });
  };
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === name && node.initializer) {
      walk(node.initializer, "");
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return texts;
}

function appPairs() {
  const en = dictionary(join(FRONTEND, "src/i18n/en.ts"), "en");
  const de = dictionary(join(FRONTEND, "src/i18n/de.ts"), "de");
  return [...en].map(([path, { text }]) => ({
    where: `${path} (de.ts:${de.get(path)?.line ?? "?"})`,
    en: text,
    de: de.get(path)?.text ?? "(fehlt)",
  }));
}

/** A Rust string literal's value, from the position of its opening quote. */
function rustString(source, from) {
  let value = "";
  for (let i = from + 1; i < source.length; i++) {
    const c = source[i];
    if (c === '"') return { value, end: i + 1 };
    if (c !== "\\") {
      value += c;
      continue;
    }
    const next = source[++i];
    // A backslash at the end of a line swallows the newline and the indent.
    if (next === "\n") while (/\s/.test(source[i + 1])) i++;
    else value += next === "n" ? " " : next === "t" ? " " : next;
  }
  return null;
}

function rustPairs() {
  const dir = join(ROOT, "src-tauri", "src");
  const rows = [];
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".rs") && f !== "i18n.rs")) {
    const source = read(join(dir, name));
    for (const call of source.matchAll(/(?<![A-Za-z0-9_])(?:tr|trf!)\(\s*/g)) {
      let at = call.index + call[0].length;
      let en;
      if (source[at] === '"') {
        en = rustString(source, at);
        at = en.end;
      } else {
        // tr(label, "Testsuite"): the English is a variable.
        const variable = /^[A-Za-z0-9_.]+/.exec(source.slice(at));
        if (!variable) continue;
        en = { value: `{${variable[0]}}` };
        at += variable[0].length;
      }
      const comma = /^\s*,\s*/.exec(source.slice(at));
      if (!comma || source[at + comma[0].length] !== '"') continue;
      const de = rustString(source, at + comma[0].length);
      const line = source.slice(0, call.index).split("\n").length;
      rows.push({ where: `src-tauri/src/${name}:${line}`, en: en.value, de: de.value });
    }
  }
  return rows;
}

/** Markup as running text; line breaks inside a heading become spaces. */
const plain = (document, html) => {
  const box = document.createElement("div");
  box.innerHTML = html.replace(/<br\s*\/?>/g, " ");
  return box.textContent;
};

function pagePairs() {
  const pages = ["landing", "contact", "status", "doc", "privacy", "terms", "imprint"].map((p) => `${p}.html`);
  const rows = [];
  for (const page of [...pages, "public/404.html"]) {
    const dom = new JSDOM(read(join(FRONTEND, page)), { includeNodeLocations: true });
    const { document } = dom.window;
    for (const el of document.querySelectorAll("*")) {
      const where = () => `frontend/${page}:${dom.nodeLocation(el)?.startLine ?? "?"}`;
      if (el.hasAttribute("data-de")) {
        const german = el.getAttribute("data-de");
        rows.push({ where: where(), en: plain(document, el.innerHTML), de: plain(document, german) });
      }
      for (const attribute of ["aria-label", "alt", "placeholder"]) {
        if (el.hasAttribute(`data-de-${attribute}`)) {
          rows.push({ where: where(), en: el.getAttribute(attribute), de: el.getAttribute(`data-de-${attribute}`) });
        }
      }
    }
  }
  return rows;
}

function sitePairs() {
  const dir = join(FRONTEND, "src/landing");
  const rows = [];
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))) {
    const file = parse(join(dir, name));
    const visit = (node) => {
      if (ts.isCallExpression(node) && node.expression.getText(file) === "tr" && node.arguments.length === 2) {
        rows.push({
          where: `${rel(file.fileName)}:${lineOf(file, node)}`,
          en: shown(node.arguments[0], file),
          de: shown(node.arguments[1], file),
        });
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return rows;
}

const cell = (text) => text.replace(/­/g, "").replace(/\s+/g, " ").trim().replace(/\|/g, "\\|");

let number = 0;
const seen = new Set();
/** One table; a pair read once is not shown again, nor is one equal in both. */
function table(title, rows) {
  const fresh = rows.filter((row) => {
    const en = cell(row.en);
    const de = cell(row.de);
    const key = `${en}\u0000${de}`;
    if (en === de || !/\p{L}/u.test(de) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [
    `## ${title} (${fresh.length})`,
    "",
    "| # | Wo | Englisch | Deutsch | Besser |",
    "| --- | --- | --- | --- | --- |",
    ...fresh.map((row) => `| ${++number} | ${row.where} | ${cell(row.en)} | ${cell(row.de)} |  |`),
    "",
  ];
}

const tables = [
  ...table("Die App", appPairs()),
  ...table("Die App: Meldungen, Befunde, Exporte (Rust)", rustPairs()),
  ...table("Website codescry.app", [...pagePairs(), ...sitePairs()]),
];

const lines = [
  `# Deutsch lesen: ${appName}`,
  "",
  "Status: **offen** (schreib hier „passt“, wenn alles stimmt)",
  "",
  "So geht's: Lies die Spalte „Deutsch“. Stimmt etwas nicht, schreib deine Fassung in die Spalte „Besser“.",
  "Leer lassen heisst: passt. Wörter in {geschweiften Klammern} setzt die App selbst ein (Namen, Zahlen).",
  "Rechtstexte und Changelog bleiben englisch und fehlen darum hier.",
  "",
  `${number} Texte, erzeugt am ${new Date().toISOString().slice(0, 10)}.`,
  "",
  ...tables,
];

if (output) {
  writeFileSync(output, lines.join("\n"), "utf8");
  console.log(`${number} texts → ${output}`);
} else {
  console.log(lines.join("\n"));
}
