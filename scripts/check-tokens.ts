#!/usr/bin/env -S bun run
// Token guard: fails when consumer CSS, Astro, HTML or JSX/TSX under the given
// directories uses a design token that no definition in scope provides, or a `.ds-*` class
// that no stylesheet has. It covers every custom-property family the system defines
// (FAMILY below). See "Token guard" in design-maintenance(7).
//
// A use is defined when one of these holds:
//   1. the generated tokens (tokens.css, density.css) define it;
//   2. a stylesheet the file @imports or links defines it;
//   3. the same file defines it earlier: a definition in a top-level rule or in
//      markup holds from there to the end of the file, a definition in a nested
//      block holds inside that block only.
// A definition is a declaration in CSS, in a style attribute, or a quoted key of a style
// object; prose that mentions `--color-x: red` defines nothing. --type-scale-* was removed
// from the system, so a use always fails.
// Usage: check-tokens.ts [--tokens CSS]... [--defs CSS]... [--allow NAME=REASON]... DIR...
//   --tokens CSS  use this stylesheet instead of the generated tokens (fast, for tests)
//   --defs CSS    also count this stylesheet's definitions as global (app-level aliases)
//   --allow N=WHY accept token N anywhere, with a mandatory reason
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { cli } from "./lib/cli.mjs";

const DESIGN = dirname(import.meta.dir);
// Every custom-property family of tokens.css and density.css; a test keeps this complete.
const FAMILY =
  "(?:color|font|type|space|z|shadow|border|layout|transition|halftone|syntax|density|breakpoint|part)" +
  "-[A-Za-z0-9-]*|(?:radius|focus-ring)(?:-[A-Za-z0-9-]*)?|cell-h|control-h|touch-min";
export const TOKEN = new RegExp(`^--(?:${FAMILY})$`);
// A name that continues into a template placeholder (`var(--space-${gap})`) is built at runtime
// and cannot be checked, so it is not a use. CSS function names ignore case.
const USE = new RegExp(`[vV][aA][rR]\\(\\s*(--(?:${FAMILY}))(?![A-Za-z0-9-]|\\$\\{)`, "g");
const GONE = /^--type-scale-/;
const DECLARATION = /(?<=^|[;{}])(\s*)(--[A-Za-z0-9-]+)\s*:/g;
const KEY =
  /(?<=[{,[]\s*)(["'])(--[A-Za-z0-9-]+)\1(?:\s+as\s+\w+)?(?:\s*\])?\s*:|setProperty\(\s*["'](--[A-Za-z0-9-]+)["']\s*,/g;
const STYLE = /(?<![\w-])style\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const FILES = /\.(css|astro|html|tsx|jsx)$/;
const SKIP = new Set(["node_modules", "dist", ".astro", ".git", "vendor"]);
const TRANSPARENT = /^@(media|supports|layer|container|scope|document)\b/;

type Event = { pos: number; kind: "use" | "def"; name: string };
type Block = { start: number; end: number; top: boolean };

const COMMENTS = /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g;
// Classes removed from the system, as whole class names: a use is always a failure.
const REMOVED = /(?<![\w-])(?:ds-syn-[a-z0-9-]+|ds-btn--secondary)(?![\w-])/g;

export function blank(text: string, re: RegExp): string {
  return text.replace(re, (m) => m.replace(/[^\n]/g, " "));
}

// Comments blanked. An HTML comment inside <script> or <style> is text of that block.
function uncomment(text: string): string {
  // The leftmost match wins, so a comment that mentions <script> never opens a block.
  const code = [...text.matchAll(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi)]
    .filter((m) => m[1])
    .map((m) => [m.index!, m.index! + m[0].length]);
  return text.replace(COMMENTS, (m, at: number) =>
    m.startsWith("<!--") && code.some(([a, b]) => at > a! && at < b!)
      ? m
      : m.replace(/[^\n]/g, " "),
  );
}

// CSS text with the inside of its strings blanked, so `content: "; --x: y"` declares nothing.
const unquote = (css: string): string =>
  css.replace(/(["'])((?:\\[\s\S]|(?!\1)[^\\\n])*)\1/g, (m) => m[0] + " ".repeat(m.length - 2) + m[0]);

const declared = (css: string, at: number): Event[] =>
  [...unquote(css).matchAll(DECLARATION)].map((m) => ({
    pos: at + m.index! + m[1]!.length,
    kind: "def" as const,
    name: m[2]!,
  }));

/** Token definitions of a stylesheet. */
export function defsOf(css: string): Set<string> {
  return new Set(declared(uncomment(css), 0).map((e) => e.name));
}

/** Definitions in markup outside <style>: style attributes and quoted keys of style objects. */
function markupDefs(text: string, ranges: [number, number][]): Event[] {
  const outside = (at: number) => !ranges.some(([a, b]) => a <= at && at < b);
  const attributes = [...text.matchAll(STYLE)].flatMap((m) => {
    const body = m[1] ?? m[2] ?? "";
    return declared(body, m.index! + m[0].length - 1 - body.length);
  });
  const keys = [...text.matchAll(KEY)].map((m) => ({
    pos: m.index! + 1,
    kind: "def" as const,
    name: (m[2] ?? m[3])!,
  }));
  return [...attributes, ...keys].filter((e) => outside(e.pos));
}

const CLASS = /(?<![\w-])ds-[a-z0-9]+(?:[_-]+[a-z0-9]+)*(?![\w-]|\$\{|\{)/g;
const SELECTOR = /\.(ds-[a-z0-9_-]+)/g;

/** The `.ds-*` classes a stylesheet has a rule for. */
export const classesOf = (css: string): Set<string> =>
  new Set([...unquote(uncomment(css)).matchAll(SELECTOR)].map((m) => m[1]!));

/** Uses of `.ds-*` classes that `known` lacks, in the quoted strings of markup: [line, class]. */
export function unknownClasses(file: string, text: string, known: Set<string>): [number, string][] {
  if (file.endsWith(".css")) return [];
  const clean = uncomment(text);
  return [...clean.matchAll(/\bclass(?:Name|:list)?\s*=\s*(?:"([^"]*)"|'([^']*)'|\{)/g)].flatMap((m) => {
    const start = m.index! + m[0].length;
    const [from, to] = m[0].endsWith("{")
      ? [start, closing(clean, start)]
      : [m.index!, start];
    return [...clean.slice(from, to).matchAll(CLASS)]
      .filter((c) => !known.has(c[0]) && !c[0].match(REMOVED))
      .map((c): [number, string] => [clean.slice(0, from + c.index!).split("\n").length, c[0]]);
  });
}

/** The end of the brace expression that opened just before `from`. */
function closing(text: string, from: number): number {
  for (let i = from, depth = 1; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0) return i;
  }
  return text.length;
}

/** Uses of removed `.ds-*` classes in one file: [line, class]. */
export function removedClasses(text: string): [number, string][] {
  const clean = uncomment(text);
  return [...clean.matchAll(REMOVED)].map((m) => [
    clean.slice(0, m.index).split("\n").length,
    m[0],
  ]);
}

/** Ranges of text that is CSS: the whole file, or the <style> bodies of markup. */
function cssRanges(file: string, text: string): [number, number][] {
  if (file.endsWith(".css")) return [[0, text.length]];
  const out: [number, number][] = [];
  for (const m of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    out.push([m.index! + m[0].indexOf(m[1]!), m.index! + m[0].indexOf(m[1]!) + m[1]!.length]);
  }
  return out;
}

/** Brace blocks of the CSS in [from, to): at-rules that only wrap rules are transparent. */
export function blocks(text: string, from: number, to: number): Block[] {
  const out: Block[] = [];
  const open: { start: number; at: boolean; rules: number }[] = [];
  let prelude = from;
  for (let i = from; i < to; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      for (i++; i < to && text[i] !== c; i++) if (text[i] === "\\") i++;
    } else if (c === "{") {
      const head = text.slice(prelude, i).trim();
      const at = TRANSPARENT.test(head);
      const rules = open.length ? open[open.length - 1]!.rules + (at ? 0 : 1) : at ? 0 : 1;
      open.push({ start: i, at, rules });
      prelude = i + 1;
    } else if (c === "}") {
      const b = open.pop();
      if (b && !b.at) out.push({ start: b.start, end: i, top: b.rules === 1 });
      prelude = i + 1;
    } else if (c === ";") {
      prelude = i + 1;
    }
  }
  return out;
}


const PACKAGE = "@jylhis/design/";
const EXPORTS: Record<string, unknown> = JSON.parse(
  readFileSync(join(DESIGN, "package.json"), "utf8"),
).exports;

/** The file of the design package that a specifier names, by the package's exports. */
function packaged(ref: string): string {
  const path = `./${ref.slice(PACKAGE.length)}`;
  for (const [name, target] of Object.entries(EXPORTS)) {
    if (typeof target !== "string") continue;
    if (name === path) return join(DESIGN, target);
    const stem = name.endsWith("*") ? name.slice(0, -1) : undefined;
    if (stem && path.startsWith(stem))
      return join(DESIGN, target.replaceAll("*", () => path.slice(stem.length)));
  }
  return join(DESIGN, path);
}

/** Stylesheets a file pulls in: CSS @import and <link href>, by path or from the design package. */
export function linked(file: string, text: string): string[] {
  const refs = [
    ...text.matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)/g),
    ...text.matchAll(/<link\b[^>]*\bhref=["']([^"']+\.css)["']/g),
  ].map((m) => m[1]!);
  return refs
    .filter((r) => !/^(https?:|\/\/|data:)/.test(r))
    .map((r) =>
      r.startsWith(PACKAGE) ? packaged(r) : r.startsWith("/") ? r : resolve(dirname(file), r),
    )
    .filter((p) => existsSync(p) && statSync(p).isFile());
}

/** Undefined-token reports for one file: [line, token]. */
export function scan(
  file: string,
  text: string,
  global: Set<string>,
  imported: Set<string>,
): [number, string][] {
  const clean = uncomment(text);
  const ranges = cssRanges(file, clean);
  const bs = ranges.flatMap(([a, b]) => blocks(clean, a, b));
  const events: Event[] = [
    ...ranges.flatMap(([a, b]) => declared(clean.slice(a, b), a)),
    ...(file.endsWith(".css") ? [] : markupDefs(clean, ranges)),
    ...[...clean.matchAll(USE)].map((m) => ({ pos: m.index!, kind: "use" as const, name: m[1]! })),
  ].sort((a, b) => a.pos - b.pos || (a.kind === "def" ? -1 : 1));

  const fileWide = new Set<string>();
  const scoped: { name: string; block: Block }[] = [];
  const bad: [number, string][] = [];
  for (const e of events) {
    const inner = bs
      .filter((b) => b.start < e.pos && e.pos < b.end)
      .sort((x, y) => y.start - x.start);
    if (e.kind === "def") {
      const mine = inner[0];
      if (!mine || mine.top) fileWide.add(e.name);
      if (mine && !mine.top) scoped.push({ name: e.name, block: mine });
      continue;
    }
    const ok = !GONE.test(e.name) && (
      global.has(e.name) ||
      imported.has(e.name) ||
      fileWide.has(e.name) ||
      scoped.some((s) => s.name === e.name && inner.includes(s.block))
    );
    if (!ok) bad.push([clean.slice(0, e.pos).split("\n").length, e.name]);
  }
  return bad;
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    if (SKIP.has(d.name)) return [];
    const p = join(dir, d.name);
    return d.isDirectory() ? walk(p) : FILES.test(d.name) ? [p] : [];
  });
}

class TokenGenerationError extends Error {}

export function generatedTokens(): string[] {
  const out = mkdtempSync(join(tmpdir(), "check-tokens-"));
  try {
    const gen = join(import.meta.dir, "generate.mjs");
    const r = Bun.spawnSync(["bun", gen, "--out", out], {
      cwd: DESIGN,
      stdout: "ignore",
      stderr: "pipe",
    });
    if (r.exitCode !== 0) throw new TokenGenerationError(r.stderr.toString());
    return readdirSync(out)
      .filter((f) => f.endsWith(".css"))
      .map((f) => readFileSync(join(out, f), "utf8"));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

// The system's own classes: those with a rule here, and the hooks its components render
// without a rule (`ds-input`), which hand-written markup may repeat.
const SYSTEM_CSS = ["components/components.css", "elements.css", "colors_and_type.css", "motion.css"];

function main(): number {
  const opts = cli({
    script: "check-tokens.ts",
    summary: "fail on a design token or a .ds-* class that nothing defines.",
    usage: "[--tokens CSS]... [--defs CSS]... [--allow NAME=REASON]... <dir>...",
    details: `--tokens CSS         use this stylesheet instead of the generated tokens
--defs CSS           count this stylesheet's definitions as global
--allow NAME=REASON  accept one token or class anywhere`,
    options: { "--tokens": "list", "--defs": "list", "--allow": "list" },
    operands: [1, Infinity],
  });
  const read = (path: string): string => {
    if (existsSync(path) && statSync(path).isFile()) return readFileSync(path, "utf8");
    console.error(`check-tokens.ts: no such stylesheet: ${path}`);
    process.exit(2);
  };
  const tokens: string[] = opts.tokens.map(read);
  const extra: string[] = opts.defs.map(read);
  const dirs: string[] = opts.operands;
  const allow = new Set<string>();
  for (const entry of opts.allow as string[]) {
    const [name, ...why] = entry.split("=");
    if (!name || why.join("=").trim() === "") {
      console.error("check-tokens.ts: --allow needs NAME=REASON");
      return 2;
    }
    allow.add(name);
  }
  let generated: string[] = [];
  if (!tokens.length) {
    try {
      generated = generatedTokens();
    } catch (e) {
      if (!(e instanceof TokenGenerationError)) throw e;
      console.error(`token generation failed:\n${e.message}`);
      return 2;
    }
  }
  const sheets = [...(tokens.length ? tokens : generated), ...extra];
  const global = new Set(sheets.flatMap((t) => [...defsOf(t)]));
  if (global.size === 0) {
    console.error("no tokens found");
    return 2;
  }
  // A class counts when the system or any stylesheet of the scanned directories has a rule for it.
  const classes = new Set(
    [...SYSTEM_CSS.map((p) => read(join(DESIGN, p))), ...extra].flatMap((t) => [
      ...classesOf(t),
    ]),
  );
  for (const file of new Bun.Glob("components/*/*.jsx").scanSync(DESIGN))
    for (const m of uncomment(read(join(DESIGN, file))).matchAll(CLASS))
      classes.add(m[0]);
  let bad = 0;
  for (const dir of dirs) {
    if (!dir || !existsSync(dir) || !statSync(dir).isDirectory()) {
      console.error(`check-tokens: no such directory: ${dir}`);
      return 2;
    }
    const found = walk(dir).map((file): [string, string] => [file, readFileSync(file, "utf8")]);
    for (const [file, text] of found)
      for (const [a, b] of cssRanges(file, text))
        for (const name of classesOf(text.slice(a, b))) classes.add(name);
    for (const [file, text] of found) {
      const sheets = linked(file, text).map((p) => readFileSync(p, "utf8"));
      const imported = new Set(sheets.flatMap((t) => [...defsOf(t)]));
      for (const [line, name] of removedClasses(text)) {
        console.log(`${file}:${line}: removed class ${name}`);
        bad++;
      }
      for (const [line, name] of unknownClasses(file, text, classes)) {
        if (allow.has(name)) continue;
        console.log(`${file}:${line}: unknown class ${name}`);
        bad++;
      }
      for (const [line, name] of scan(file, text, global, imported)) {
        if (allow.has(name)) continue;
        console.log(`${file}:${line}: undefined token ${name}`);
        bad++;
      }
    }
  }
  return bad > 0 ? 1 : 0;
}

if (import.meta.main) process.exit(main());
