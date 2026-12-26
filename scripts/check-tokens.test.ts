import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { emitDensityCss, emitTokensCss } from "./lib/emit.mjs";
import { load } from "./lib/source.mjs";
import { project } from "./test-support.ts";
import { classesOf, defsOf, linked, removedClasses, scan, TOKEN, unknownClasses } from "./check-tokens.ts";

const g = new Set(["--color-bg"]);
const none = new Set<string>();
const names = (css: string, file = "x.css") => scan(file, css, g, none).map(([, n]) => n);

test("generated tokens are defined", () => {
  expect(names("a { color: var(--color-bg); }")).toEqual([]);
});

test("unknown token is flagged with its line", () => {
  expect(scan("x.css", "a {\n color: var(--color-nope);\n}", g, none)).toEqual([
    [2, "--color-nope"],
  ]);
});

test("use before a top-level definition is flagged", () => {
  const css = "a { color: var(--color-x); }\n:root { --color-x: red; }";
  expect(names(css)).toEqual(["--color-x"]);
});

test("use after a top-level definition passes, also through @media", () => {
  const css = "@media print { :root { --color-x: red; } }\na { color: var(--color-x); }";
  expect(names(css)).toEqual([]);
});

test("a nested definition holds only inside its block", () => {
  const css = ".a { .b { --color-x: red; color: var(--color-x); } color: var(--color-x); }";
  expect(names(css)).toEqual(["--color-x"]);
});

test("imported stylesheets count", () => {
  expect(scan("x.css", "a { color: var(--color-y); }", g, new Set(["--color-y"]))).toEqual([]);
});

test("astro style block and markup attribute definitions", () => {
  const astro =
    '<p style="--space-q: 1px">x</p>\n<style>\n a { margin: var(--space-q); }\n</style>';
  expect(names(astro, "x.astro")).toEqual([]);
  expect(names("<style>a{color:var(--color-z)}</style>", "x.astro")).toEqual(["--color-z"]);
});

test("comments are ignored", () => {
  expect(names("/* var(--color-nope) */ a { color: var(--color-bg); }")).toEqual([]);
});

test("HTML comments define nothing", () => {
  const html = "<!-- --color-x: red; -->\n<p style=\"color: var(--color-x)\">x</p>";
  expect(names(html, "x.html")).toEqual(["--color-x"]);
  expect(defsOf("<!-- --color-x: red; -->").size).toBe(0);
});

test("removed ds classes are reported with their line", () => {
  const text =
    '<p class="ds-btn">\n<i class="ds-syn-keyword ds-btn--secondary"></i>\n<!-- ds-syn-old -->';
  expect(removedClasses(text)).toEqual([
    [2, "ds-syn-keyword"],
    [2, "ds-btn--secondary"],
  ]);
});

const cli = (...args: string[]) => {
  const r = Bun.spawnSync(["bun", `${import.meta.dir}/check-tokens.ts`, ...args]);
  return { status: r.exitCode, err: r.stderr.toString() };
};

test("a missing directory exits 2", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-tokens-test-"));
  try {
    const css = join(dir, "t.css");
    writeFileSync(css, ":root { --color-bg: red; }");
    const r = cli("--tokens", css, join(dir, "missing"));
    expect(r.status).toBe(2);
    expect(r.err).toContain("no such directory");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a removed class matches only as a whole class name", () => {
  const names = (t: string) => removedClasses(t).map(([, c]) => c);
  expect(names('<i class="ds-btn--secondary-x ds-btn--secondary-"></i>')).toEqual([]);
  expect(names('<i class="a ds-btn--secondary b"></i>')).toEqual(["ds-btn--secondary"]);
});

test("an HTML comment inside script or style is text, outside it is blanked", () => {
  const style = "<style>\n/* <!-- */ :root { --color-x: red; }\n/* --> */</style>";
  expect(defsOf(style).has("--color-x")).toBe(true);
  const script = "<script>const a = '<!--'; const s = 'ds-btn--secondary'; // -->\n</script>";
  expect(removedClasses(script).length).toBe(1);
  expect(defsOf("<!-- --color-x: red; -->").size).toBe(0);
});

test("an HTML comment that mentions <script> does not open a script span", () => {
  const text = "<!-- <script> -->\n<!-- --color-x: red; -->\n<script>const a = 1;</script>";
  expect(defsOf(text).has("--color-x")).toBe(false);
});

test("a name built in a template literal is not a use, a complete name still is", () => {
  expect(names("const s = `var(--space-${gap})`;", "x.jsx")).toEqual([]);
  expect(names("const s = `var(--color-nope)`;", "x.jsx")).toEqual(["--color-nope"]);
});

test("the guard covers every custom property the system defines", () => {
  const { core, theme } = load();
  const defined = [...defsOf(emitTokensCss(core, theme)), ...defsOf(emitDensityCss(core))];
  expect(defined.length).toBeGreaterThan(100);
  expect(defined.filter((name) => !TOKEN.test(name))).toEqual([]);
  for (const name of ["--type-nope-size", "--z-nope", "--radius-lg", "--shadow-raised", "--focus-ring-x"])
    expect(names(`a { x: var(${name}); }`)).toEqual([name]);
  expect(names("a { x: var(--ds-gap) var(--my-color); }")).toEqual([]);
});

test("a removed --type-scale-* token fails also where the file defines it", () => {
  expect(names(":root { --type-scale-1: 1rem; }\na { font-size: var(--type-scale-1); }")).toEqual([
    "--type-scale-1",
  ]);
});

test("VAR() is a use: CSS function names ignore case", () => {
  expect(names("a { color: VAR(--color-nope); }")).toEqual(["--color-nope"]);
});

test("only CSS, style attributes and style objects define a token", () => {
  const use = "<style>a { color: var(--color-fake); }</style>";
  expect(names(`<p>Set --color-fake: red here.</p>${use}`, "x.astro")).toEqual(["--color-fake"]);
  expect(names(`<p title="--color-fake: red">x</p>${use}`, "x.astro")).toEqual(["--color-fake"]);
  expect(names(`<p style='--color-fake: red'>x</p>${use}`, "x.astro")).toEqual([]);
  expect(names('const s = { "--color-fake": 1, color: "var(--color-fake)" };', "x.tsx")).toEqual([]);
  expect(names('const s = on ? "--color-fake" : "var(--color-fake)";', "x.tsx")).toEqual(["--color-fake"]);
  const text = 'a::after { content: "; --color-fake: red"; color: var(--color-fake); }';
  expect(names(text)).toEqual(["--color-fake"]);
});

test("an unknown ds class is reported, a built name and other text are not", () => {
  const known = classesOf(".ds-btn, .ds-btn--quiet:hover { color: red; }");
  const found = (text: string, file = "x.tsx") => unknownClasses(file, text, known).map(([, c]) => c);
  expect([...known]).toEqual(["ds-btn", "ds-btn--quiet"]);
  expect(found('<a className="ds-btn ds-nope">')).toEqual(["ds-nope"]);
  expect(found('<a className={on ? "ds-btn--quiet" : `ds-btn--${kind}`}>')).toEqual([]);
  expect(found('<a className={[a, "ds-other"].join(" ")}>ds-text</a>')).toEqual(["ds-other"]);
  expect(found('<a class="ds-nope" id="ds-id">', "x.astro")).toEqual(["ds-nope"]);
});

test("the command takes the classes of the system and of the scanned stylesheets", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-tokens-test-"));
  try {
    mkdirSync(join(dir, "src"));
    const css = join(dir, "t.css");
    writeFileSync(css, ":root { --color-bg: red; }");
    writeFileSync(join(dir, "src/own.css"), ".ds-local { color: var(--color-bg); }");
    writeFileSync(join(dir, "src/a.tsx"), '<a className="ds-btn ds-input ds-local ds-nope" />');
    const r = Bun.spawnSync(["bun", `${import.meta.dir}/check-tokens.ts`, "--tokens", css, join(dir, "src")]);
    expect(r.exitCode).toBe(1);
    expect(r.stdout.toString().trim().split("\n")).toEqual([`${join(dir, "src/a.tsx")}:1: unknown class ds-nope`]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a sheet imported from the design package defines its tokens", () => {
  const css = '@import "@jylhis/design/shadcn/tokens.css";';
  expect(linked("/x/index.css", css)).toEqual([join(project, "platforms/shadcn/tokens.css")]);
});
