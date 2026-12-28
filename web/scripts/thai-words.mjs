/**
 * Every Thai string in the site's source, and how `src/lib/thai/breakThai.ts` splits it.
 *
 *   node scripts/thai-words.mjs         lists the runs with a word that `words.ts` does not know (exit 1 if any)
 *   node scripts/thai-words.mjs --all   prints every string split as the site will break it, to read through
 *
 * The unit test (`thaiBreak.test.ts`) uses the same scan.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { THAI_RUN, splitThai } from "../src/lib/thai/breakThai.ts";

const SRC = fileURLToPath(new URL("../src", import.meta.url));
const WORDS = join(SRC, "lib/thai/words.ts");
// Server-only prompt, never rendered; its words would only grow the home bundle.
const TAROT_PROMPT = join(SRC, "lib/tarot/tarotPrompt.ts");

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) && path !== WORDS && path !== TAROT_PROMPT ? [path] : [];
  });
}

const TEMPLATE_PARTS = [ts.SyntaxKind.TemplateHead, ts.SyntaxKind.TemplateMiddle, ts.SyntaxKind.TemplateTail];

/** String literals, template parts and JSX text with Thai in them (never comments): `{ file, text }`. */
export function thaiStrings() {
  const found = [];
  for (const path of sourceFiles(SRC)) {
    const kind = path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, kind);
    const file = relative(SRC, path);
    const visit = (node) => {
      if (ts.isRegularExpressionLiteral(node)) return;
      if (ts.isStringLiteralLike(node) || ts.isJsxText(node) || TEMPLATE_PARTS.includes(node.kind)) {
        if (node.text.search(THAI_RUN) >= 0) found.push({ file, text: node.text.replace(/\s+/g, " ").trim() });
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

/** Thai text straight inside a component from a package, which `jsx-runtime.ts` never sees. */
export function textInPackageComponents() {
  const found = [];
  for (const path of sourceFiles(SRC).filter((name) => name.endsWith("x"))) {
    const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const packaged = new Set();
    const visit = (node) => {
      if (ts.isImportDeclaration(node) && !/^(@\/|\.)/.test(node.moduleSpecifier.text)) {
        const { name, namedBindings } = node.importClause ?? {};
        if (name) packaged.add(name.text);
        if (namedBindings && ts.isNamedImports(namedBindings)) namedBindings.elements.forEach((e) => packaged.add(e.name.text));
      }
      if (ts.isJsxElement(node) && packaged.has(node.openingElement.tagName.getText())) {
        for (const child of node.children) {
          // Anything in braces could be text too.
          if (ts.isJsxExpression(child) ? child.expression : ts.isJsxText(child) && child.text.search(THAI_RUN) >= 0) {
            found.push(`${relative(SRC, path)}: ${child.getText().trim()}`);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

/** The runs (Thai letters with nothing between them) that hold a word the list does not know. */
export function unknownRuns(strings = thaiStrings()) {
  const unknown = new Map();
  for (const { file, text } of strings) {
    for (const [run] of text.matchAll(THAI_RUN)) if (splitThai(run) === null) unknown.set(run, file);
  }
  return [...unknown].map(([run, file]) => ({ run, file }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const strings = thaiStrings();
  if (process.argv.includes("--all")) {
    for (const text of new Set(strings.map((s) => s.text))) {
      console.log(text.replace(THAI_RUN, (run) => splitThai(run)?.join("|") ?? `⟦${run}⟧`));
    }
  }
  const unknown = unknownRuns(strings);
  const icu = new Intl.Segmenter("th", { granularity: "word" });
  for (const { run, file } of unknown) {
    console.log(`${file}: ${run}  (a dictionary's guess: ${[...icu.segment(run)].map((s) => s.segment).join("|")})`);
  }
  console.log(`${strings.length} Thai strings, ${unknown.length} runs with a word missing from src/lib/thai/words.ts`);
  process.exitCode = unknown.length > 0 ? 1 : 0;
}
