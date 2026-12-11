// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Finds words a person reads that are written into a screen instead of
 * en.ts / de.ts, so the German app never shows a stray English line. It reads
 * the source, so the list it prints is the to-do list.
 *
 * It flags:
 * - text between JSX tags, also inside {…} (cond ? "A" : "B", name ?? "C"),
 *   and text attributes (aria-label, placeholder, title…)
 * - text in object fields and defaults named like UI text (label, title…)
 * - messages handed to toasts, errors and setError-style setters
 *
 * Not checked: the two dictionaries, the changelog (English by decision), the
 * website (src/landing, its own translation), tests. A line that must stay as
 * it is (a brand name, a message only a developer sees) carries the comment
 * `i18n-ignore` on the same line or the line above. On the line that opens a
 * JSX element, it covers the whole element.
 */

const SRC = fileURLToPath(new URL("..", import.meta.url));
const SKIP_DIRS = ["landing", "test"];
const SKIP_FILES = [join("i18n", "en.ts"), join("i18n", "de.ts"), join("lib", "changelog.ts")];

const TEXT_ATTRIBUTES = new Set([
  "aria-label",
  "aria-description",
  "aria-placeholder",
  "aria-valuetext",
  "placeholder",
  "title",
  "alt",
  "label",
  "description",
  "hint",
  "subtitle",
  "error",
  "confirmLabel",
  "cancelLabel",
  "emptyText",
  "message",
  "heading",
]);

const TEXT_FIELDS = new Set([
  "label",
  "title",
  "description",
  "hint",
  "subtitle",
  "confirmLabel",
  "cancelLabel",
  "message",
  "placeholder",
  "headline",
  "subheadline",
  "cta",
  "heading",
  "text",
]);

/** Calls whose first argument is shown to the person. */
const MESSAGE_CALLS = /^(success|error|warning|info|alert|confirm|setError|set\w*Error|setMessage|setNotice)$/;

const LETTERS = /\p{L}{2,}/u;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIP_DIRS.includes(relative(SRC, path)) ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) &&
      !/\.(test|spec)\.tsx?$/.test(entry.name) &&
      !entry.name.endsWith(".d.ts") &&
      !SKIP_FILES.includes(relative(SRC, path))
      ? [path]
      : [];
  });
}

function literalText(node: ts.Node | undefined): string | null {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) return [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(" ");
  if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node)) return literalText(node.expression);
  return null;
}

/** The texts an expression can show: a literal, or the branches of ?:, &&, || and ??. */
function texts(node: ts.Node | undefined): string[] {
  if (!node) return [];
  const text = literalText(node);
  if (text !== null) return [text];
  if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node)) return texts(node.expression);
  if (ts.isConditionalExpression(node)) return [...texts(node.whenTrue), ...texts(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind;
    if (
      op === ts.SyntaxKind.AmpersandAmpersandToken ||
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken
    ) {
      return [...texts(node.left), ...texts(node.right)];
    }
  }
  return [];
}

function nameOf(node: ts.PropertyName | ts.BindingName | ts.JsxAttributeName): string | null {
  if (ts.isIdentifier(node) || ts.isStringLiteral(node)) return node.text;
  if (ts.isJsxNamespacedName(node)) return `${node.namespace.text}:${node.name.text}`;
  return null;
}

function calleeName(expression: ts.Expression): string | null {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text;
  return null;
}

interface Finding {
  file: string;
  line: number;
  text: string;
}

function findUntranslated(path: string, source = readFileSync(path, "utf8")): Finding[] {
  const kind = path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, kind);
  const lines = source.split("\n");
  const findings: Finding[] = [];
  const rel = relative(SRC, path).split(sep).join("/");
  const ignored = (line: number) => lines[line]?.includes("i18n-ignore") || lines[line - 1]?.includes("i18n-ignore");

  const report = (node: ts.Node, text: string) => {
    const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line;
    if (ignored(line)) return;
    findings.push({ file: rel, line: line + 1, text: text.replace(/\s+/g, " ").trim() });
  };
  const reportIfText = (node: ts.Node, value: ts.Node | undefined) => {
    for (const text of texts(value)) if (LETTERS.test(text)) report(node, text);
  };

  const visit = (node: ts.Node): void => {
    if (
      (ts.isJsxElement(node) || ts.isJsxFragment(node)) &&
      ignored(file.getLineAndCharacterOfPosition(node.getStart(file)).line)
    ) {
      return; // the whole element stays as it is
    }
    if (ts.isJsxText(node)) {
      if (LETTERS.test(node.text)) report(node, node.text);
    } else if (ts.isJsxExpression(node) && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
      reportIfText(node, node.expression);
    } else if (ts.isJsxAttribute(node)) {
      const name = nameOf(node.name);
      if (name && TEXT_ATTRIBUTES.has(name)) reportIfText(node, node.initializer);
    } else if (ts.isPropertyAssignment(node)) {
      const name = nameOf(node.name);
      if (name && TEXT_FIELDS.has(name)) reportIfText(node, node.initializer);
    } else if ((ts.isParameter(node) || ts.isBindingElement(node)) && node.initializer) {
      const name = nameOf(node.name);
      if (name && TEXT_FIELDS.has(name)) reportIfText(node, node.initializer);
    } else if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const callee = node.expression;
      const name = callee.kind === ts.SyntaxKind.SuperKeyword ? "super" : calleeName(callee);
      const args = node.arguments ?? ts.factory.createNodeArray();
      if (name && (MESSAGE_CALLS.test(name) || name === "super" || (ts.isNewExpression(node) && name.endsWith("Error")))) {
        reportIfText(args[0] ?? node, args[0]);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return findings;
}

describe("translations", () => {
  it("finds the kinds of text it is meant to find", () => {
    const sample = [
      "const a = <p>Hello there</p>;",
      'const b = <Input placeholder="Your name" />;',
      'const c = { label: "Settings" };',
      'toast.success("Saved");',
      "const d = <p>{t.title}</p>;",
      "const e = <p>GitHub</p>; // i18n-ignore",
      "",
      'throw new Error("Something broke");',
    ].join("\n");
    expect(findUntranslated(join(SRC, "sample.tsx"), sample).map((f) => f.line)).toEqual([1, 2, 3, 4, 8]);
  });

  it("leaves no English-only text on screen", () => {
    const findings = sourceFiles(SRC).flatMap((path) => findUntranslated(path));
    const report = findings.map((f) => `${f.file}:${f.line}  ${f.text}`).join("\n");
    expect(findings, `Text that belongs in en.ts and de.ts:\n${report}`).toEqual([]);
  });
});
