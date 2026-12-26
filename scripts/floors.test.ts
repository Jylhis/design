import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { contrastProblems, sizeProblems } from "./lib/floors.mjs";
import { claimProblems } from "./lib/source-checks.mjs";
import { loadTokens } from "./lib/tokens.mjs";
import { bevelProblems, rawSizeProblems } from "./lib/css-rules.mjs";
import { project } from "./test-support.ts";

const read = (p: string) => JSON.parse(readFileSync(`${project}/tokens/${p}`, "utf8"));
type Edits = Record<string, (doc: any) => void>;

// The token model with some files changed in memory.
const model = (edits: Edits = {}) =>
  loadTokens((p: string) => {
    const doc = read(p);
    edits[p.replace(".tokens.json", "")]?.(doc);
    return doc;
  }, "0.0.0");
const contrastOf = (edits?: Edits) => contrastProblems(model(edits).theme).join("\n");
const sizesOf = (edit: (doc: any) => void) => sizeProblems(model({ base: edit }).core).join("\n");
const ext = (tok: any) => tok.$extensions["com.jylhis"];
const hex = (h: string) => ({
  colorSpace: "srgb",
  components: [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255),
  hex: h,
});

test("the tracked tokens hold every floor", () => {
  expect(contrastOf()).toBe("");
  expect(sizeProblems(model().core)).toEqual([]);
});

test("a value under a floor fails although its claim is gone", () => {
  const out = contrastOf({
    light: (d) => {
      delete ext(d.color["text-muted"]).contrast;
      d.color["text-muted"].$value = hex("#9a9184");
    },
  });
  expect(out).toContain("text-muted on bg (light)");
});

test("a claim lowered under the floor fails although the value holds", () => {
  const out = contrastOf({ dark: (d) => (ext(d.color.text).contrast[0].min = 3) });
  expect(out).toContain("text on bg (dark) claims 3:1, below the floor 7:1");
});

test("a contrast variant holds AAA on every ground, not on bg alone", () => {
  const out = contrastOf({
    "dark-contrast": (d) => {
      d.color["text-muted"].$value = hex("#9d9d9d");
      delete d.color["text-muted"].$extensions;
    },
  });
  expect(out).not.toContain("text-muted on bg (dark-contrast) =");
  expect(out).toContain("text-muted on surface-raised (dark-contrast) =");
});

test("the hairline holds 3:1 in the base modes", () => {
  const out = contrastOf({ light: (d) => (d.color.border.$value = hex("#c9c2b4")) });
  expect(out).toContain("border on bg (light)");
});

test("an ANSI slot under AA fails, bright black and the Amber black excepted", () => {
  const out = contrastOf({
    light: (d) => {
      d.ansi.cyan.$value = hex("#7fb0b8");
      d.ansi["bright-black"].$value = hex("#847c6e");
    },
  });
  expect(out).toContain("ANSI cyan on bg (light)");
  expect(out).toContain("ANSI cyan on bg-subtle (light)");
  expect(out).not.toMatch(/ANSI bright-black on [\w-]+ \(light\)/);
  // Terminals print text in bright black, so a contrast variant holds it to AAA too.
  expect(out).toContain("ANSI bright-black on bg-subtle (light-contrast)");
  expect(contrastOf({ dark: (d) => (d.ansi.black.$value = hex("#0b0b0b")) })).not.toContain("ANSI");
});

test("a claim raises a pair's floor and never lowers it", () => {
  const claim = (min: number) => (d: any) => {
    d.color.text.$extensions["com.jylhis"].contrast.push({ on: "{color.selection-bg}", min });
  };
  expect(contrastOf({ light: claim(20) })).toContain("pair text on selection-bg (light)");
  const lowered = contrastOf({
    light: (d) => {
      claim(1.5)(d);
      d.color["selection-bg"].$value = hex("#8a7440");
    },
  });
  expect(lowered).toContain("pair text on selection-bg (light)");
});

test("a new role needs a floor or a reason", () => {
  const add = (d: any) => (d.color.sparkle = { $value: "{color.text}" });
  expect(contrastOf({ light: add, dark: add })).toContain("sparkle has no contrast floor");
});

test("a painted ground without a foreground pair fails", () => {
  const out = contrastOf({ base: (d) => delete d.foreground["bevel-face"] });
  expect(out).toContain("bevel-face has no foreground pair");
});

test("two inks that merge without hue fail", () => {
  const out = contrastOf({ dark: (d) => (d.color["text-faint"].$value = d.color["text-muted"].$value) });
  expect(out).toContain("text-muted and text-faint (dark)");
});

test("the size, focus and motion floors", () => {
  const px = (value: number) => ({ value, unit: "px" });
  expect(sizesOf((d) => (d.density.compact["control-h"].$value = px(20)))).toContain(
    "density.compact.control-h is 20px, floor 32px",
  );
  expect(sizesOf((d) => (d.density["coarse-pointer-floor"].$value = px(40)))).toContain("floor 44px");
  const small = sizesOf((d) => (d.type.style.small.$value.fontSize.value = 0.5));
  expect(small).toContain("type.style.small is 0.5rem, floor 0.875rem");
  expect(sizesOf((d) => (d.border.focus.$value = px(3)))).toContain("border.focus 3px differ");
  const slow = sizesOf((d) => (d.motion["surface-exit"].$value = d.motion["surface-enter"].$value));
  expect(slow).toContain("is not shorter than");
});

test("a malformed claim is an error", () => {
  const problems = (claim: unknown) =>
    claimProblems({ light: { color: { x: { $value: "", $extensions: { "com.jylhis": { contrast: [claim] } } } } } })
      .join("\n");
  const on = "{color.bg}";
  expect(problems({ on, min: 4.5 })).toBe("");
  expect(problems({ on, mim: 4.5 })).toContain("unknown key mim");
  for (const min of [undefined, null, "7", NaN, 0, 40]) expect(problems({ on, min })).toContain("no min");
  expect(problems({ on: "bg", min: 7 })).toContain("names no ground");
  expect(problems({ on, min: 7, tint: 10 })).toContain("tint outside");
});

test("a bevel is read only by pressables and fields", () => {
  const messages = (css: string) => bevelProblems(css).map((p: any) => `${p.line}: ${p.message}`).join("\n");
  for (const css of [
    ".ds-card { border-color: var(--color-bevel-hi); }",
    ".ds-btn .ds-card { border-color: var( --ds-bevel-raised ); }",
    "@media print { :is(.ds-btn, .ds-card) { border-width: var(--border-bevel); } }",
    ".ds-card::before { background: var(--color-primary-hi); }",
    ".ds-card:hover { --edge: var(--color-bevel-lo); }",
  ])
    expect(messages(css)).toContain(".ds-card reads");
  expect(messages("/* a */\n\n.ds-card { color: var(--color-bevel-hi); }")).toStartWith("3: ");
  for (const css of [
    ".ds-btn--ghost:active:enabled { border-color: var(--ds-bevel-pressed); }",
    ".ds-switch__input:checked + .ds-switch__track::before { background: var(--color-bevel-face); }",
    ':where(button:not([class]), [type="submit"]) { border: var(--border-bevel) solid; }',
    ":root,\n[data-mode] { --ds-bevel-raised: var(--color-bevel-hi); }",
    "/* .ds-card { color: var(--color-bevel-hi) } */",
  ])
    expect(messages(css)).toBe("");
});

test("a raw size or ratio is found, a structural one is not", () => {
  const messages = (css: string) => rawSizeProblems(css, ["40em"]).map((p: any) => p.message).join("\n");
  for (const [decl, lit] of [
    ["gap: 6px", "6px"],
    ["padding: 0.4rem var(--space-md)", "0.4rem"],
    ["margin: -1px", "-1px"],
    ["font: 500 var(--type-label-size) / 1.6 var(--font-mono)", "1.6"],
    ["font: 500 var(--type-label-size) / 2 var(--font-mono)", "2"],
    ["line-height: 1.45", "1.45"],
    ["opacity: 0.28", "0.28"],
    ["min-height: calc(var(--cell-h) * 1.8)", "1.8"],
    ["--ds-thumb-w: 1.25rem", "1.25rem"],
    ["width: min(24rem, 100vw)", "24rem"],
  ])
    expect(messages(`.x { ${decl}; }`)).toContain(`raw size ${lit} in`);
  expect(messages("@media (max-width: 30em) { .x { gap: 0; } }")).toContain("not a breakpoint token");
  for (const css of [
    ".x { inline-size: 1em; width: min(100%, calc(100vw - 2 * var(--space-md))); line-height: 1; }",
    ".x { top: 50%; margin: 0 calc(-1 * var(--space-2xs)); opacity: 0; font-weight: 500; }",
    "@media (max-width: 40em) { .x { flex: 1 1 auto; grid-template-columns: repeat(4, 1fr); } }",
    ".x { transition: color var(--transition-fast); background: url(a-6px.svg); }",
  ])
    expect(messages(css)).toBe("");
});
