import { afterEach, expect, test } from "bun:test";
import { readFileSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { artifactSample } from "./lib/artifact-sample.mjs";
import { loadTokens } from "./lib/tokens.mjs";
import { drop, makeTree, project, run } from "./test-support.ts";

const trees: string[] = [];
afterEach(() => trees.splice(0).forEach(drop));

const FOUR = [
  { id: "paper" },
  { id: "amber" },
  { id: "paper-contrast" },
  { id: "amber-contrast" },
];
const TWO = FOUR.slice(0, 2);
const FILES = ["base", "light", "dark", "light-contrast", "dark-contrast"].map(
  (m) => `tokens/${m}.tokens.json`,
);

// A copy of the tree, every token file dated long ago, and an artifact file beside it.
const setup = (artifact: unknown) => {
  const t = makeTree();
  trees.push(t);
  const old = new Date(2020, 0, 1);
  for (const f of FILES) utimesSync(`${t}/${f}`, old, old);
  writeFileSync(`${t}/artifact.json`, JSON.stringify(artifact));
  return t;
};
const touched = (t: string) =>
  FILES.filter((f) => statSync(`${t}/${f}`).mtime.getFullYear() !== 2020).map((f) =>
    f.replace(/^tokens\/|\.tokens\.json$/g, ""),
  );
const importer = (t: string, ...flags: string[]) =>
  run(t, "tokens-import.mjs", [`${t}/artifact.json`, ...flags]);

test("a mode the artifact leaves out stays unchanged, never filled from light", () => {
  const bg = { paper: "#ffffff", amber: "#0b0b0b" };
  const t = setup({ color: { themes: FOUR, tokens: [{ name: "bg", value: bg }] } });
  const r = importer(t);
  expect(r.status).toBe(0);
  expect(r.out).toContain("color.bg (light):");
  // The sparse contrast layer inherits the ground, and the report says so.
  expect(r.out).toContain("moves along: color.bg (light-contrast)");
  expect(r.out).not.toContain("(dark-contrast)");
  expect(touched(t)).toEqual(["light"]);
});

test("a type style that omits keys keeps the repo's values for them", () => {
  const base = JSON.parse(readFileSync(`${project}/tokens/base.tokens.json`, "utf8"));
  const name = Object.keys(base.type.style).find((k) => !k.startsWith("$"))!;
  const was = base.type.style[name].$value;
  const styles = [{ name, fontSize: "9rem" }];
  const t = setup({ color: { themes: TWO, tokens: [] }, type: { groups: [{ styles }] } });
  const r = importer(t);
  expect(r.status).toBe(0);
  const now = JSON.parse(readFileSync(`${t}/tokens/base.tokens.json`, "utf8")).type.style[name];
  expect(now.$value.fontSize).toEqual({ value: 9, unit: "rem" });
  expect(now.$value.lineHeight).toEqual(was.lineHeight);
  expect(now.$value.fontWeight).toEqual(was.fontWeight);
  expect(r.out).not.toContain("undefined");
  expect(touched(t)).toEqual(["base"]);
});

test("nothing is written when nothing changed, or on a dry run", () => {
  const same = artifactSample(["paper", "amber"]);
  const t = setup(same);
  expect(importer(t).out).toContain("no changes");
  expect(touched(t)).toEqual([]);
  const edited = structuredClone(same);
  edited.color.tokens.find((t: { name: string }) => t.name === "bg").value.paper = "#ffffff";
  writeFileSync(`${t}/artifact.json`, JSON.stringify(edited));
  expect(importer(t, "--dry-run").status).toBe(0);
  expect(touched(t)).toEqual([]);
  expect(importer(t).status).toBe(0);
  expect(touched(t)).toEqual(["light"]);
});

test("a two-theme artifact leaves the contrast files alone", () => {
  const bg = { paper: "#ffffff", amber: "#0b0b0b" };
  const t = setup({ color: { themes: TWO, tokens: [{ name: "bg", value: bg }] } });
  importer(t);
  expect(touched(t)).toEqual(["light"]);
});

test("a contrast import writes a sparse override and leaves the resolved claims alone", () => {
  const value = { "amber-contrast": "#b4f5bd" };
  const t = setup({ color: { themes: FOUR, tokens: [{ name: "status-ok", value }] } });
  const count = () =>
    loadTokens((p: string) => JSON.parse(readFileSync(`${t}/tokens/${p}`, "utf8")), "0.0.0")
      .theme.contrast.length;
  const before = count();
  const r = importer(t);
  expect(r.status).toBe(0);
  expect(r.out).toContain("status.ok (dark-contrast)");
  const file = JSON.parse(readFileSync(`${t}/tokens/dark-contrast.tokens.json`, "utf8"));
  const own = JSON.parse(readFileSync(`${project}/tokens/dark-contrast.tokens.json`, "utf8"));
  const name = file.status.ok.$value.slice("{palette.".length, -1);
  expect(file.palette[name].$value.hex).toBe("#b4f5bd");
  expect(file.palette["green-85"]).toBeUndefined();
  expect(file.status.ok).toEqual({ ...own.status.ok, $value: file.status.ok.$value });
  expect(count()).toBe(before);
});

const colorImport = (tokens: unknown[]) => {
  const t = setup({ color: { themes: TWO, tokens } });
  return { t, r: importer(t) };
};
const doc = (t: string, mode: string) =>
  JSON.parse(readFileSync(`${t}/tokens/${mode}.tokens.json`, "utf8"));

test("a role never takes a literal: a role that follows another is reported, not written", () => {
  const { t, r } = colorImport([{ name: "syntax-comment", value: { paper: "#123456", amber: "#654321" } }]);
  expect(r.out).toContain("not written: syntax.comment (light)");
  expect(r.out).toContain("it follows {color.text-muted}");
  expect(touched(t)).toEqual([]);
});

test("a colour another primitive holds rebinds the role to that primitive", () => {
  const light = JSON.parse(readFileSync(`${project}/tokens/light.tokens.json`, "utf8"));
  const label = light.palette["ochre-49"].$value.hex;
  const { t, r } = colorImport([{ name: "primary", value: { paper: label } }]);
  expect(r.out).toContain("color.primary (light)");
  expect(r.out).toContain("now palette.ochre-49");
  expect(doc(t, "light").color.primary.$value).toBe("{palette.ochre-49}");
});

test("a new colour becomes a primitive named by the rule, and the unheld one is dropped", () => {
  const { t, r } = colorImport([{ name: "primary-edge", value: { paper: "#7a0000" } }]);
  expect(r.out).toContain("now palette.red-36");
  expect(r.out).toContain("palette.red-29 (light): dropped");
  expect(doc(t, "light").palette["red-36"].$value.hex).toBe("#7a0000");
  expect(doc(t, "light").palette["red-29"]).toBeUndefined();
  expect(doc(t, "light").color["primary-edge"].$value).toBe("{palette.red-36}");
});

test("a role leaves a primitive it shares, and the other roles keep their colour", () => {
  const { t, r } = colorImport([{ name: "text", value: { paper: "#003a4a" } }]);
  const [was, now] = [doc(project, "light"), doc(t, "light")];
  const primitive = now.color.text.$value.slice("{palette.".length, -1);
  expect(now.palette[primitive].$value.hex).toBe("#003a4a");
  expect(now.color.rule).toEqual(was.color.rule);
  expect(now.palette["warm-24"]).toEqual(was.palette["warm-24"]);
  expect(r.out).toContain("moves along: chart.ink (light): #22201c → #003a4a");
});

test("a near twin of a shared primitive is reported, not written", () => {
  const { t, r } = colorImport([{ name: "rule", value: { paper: "#24221e" } }]);
  expect(r.out).toContain("not written: color.rule (light)");
  expect(r.out).toContain("too close to palette.warm-24");
  expect(touched(t)).toEqual([]);
});

test("the result does not depend on the order of the tokens, and no two edits end on one colour", () => {
  const blue = doc(project, "light").palette["blue-47"].$value.hex;
  const tokens = [
    { name: "chart-2", value: { paper: "#006a9a" } },
    { name: "chart-5", value: { paper: blue } },
    { name: "link", value: { paper: "#003a8f" } },
    { name: "accent", value: { paper: doc(project, "light").palette["blue-43"].$value.hex } },
  ];
  const results = [tokens, [...tokens].reverse()].map((list) => {
    const { t, r } = colorImport(list);
    expect(r.out).not.toContain("not written");
    return doc(t, "light");
  });
  expect(results[1]).toEqual(results[0]);
  const hex = (path: string): string => {
    const value = path.split(".").reduce((n, k) => n[k], results[0]).$value;
    return typeof value === "string" ? hex(value.slice(1, -1)) : value.hex;
  };
  expect([hex("chart.2"), hex("chart.5")]).toEqual(["#006a9a", blue]);
  expect([hex("color.link"), hex("color.accent")]).toEqual(["#003a8f", "#003a8f"]);
});

test("a contrast token that states only claims keeps them and its description", () => {
  const value = { "amber-contrast": "#ffd75e" };
  const t = setup({ color: { themes: FOUR, tokens: [{ name: "status-warn", value }] } });
  const path = `${t}/tokens/dark-contrast.tokens.json`;
  const own = JSON.parse(readFileSync(path, "utf8"));
  expect(own.status.warn.$value).toBeUndefined();
  own.status.warn.$description = "kept";
  writeFileSync(path, JSON.stringify(own));
  expect(importer(t).out).toContain("status.warn (dark-contrast)");
  const { $value, ...rest } = doc(t, "dark-contrast").status.warn;
  expect($value).toStartWith("{palette.");
  expect(rest).toEqual(own.status.warn);
});

test("a contrast edit that keeps the name of a base primitive is reported, not written", () => {
  // #3a3021 would take the name warm-32, which the base mode owns.
  const value = { "amber-contrast": "#3a3021" };
  const t = setup({ color: { themes: FOUR, tokens: [{ name: "selection-bg", value }] } });
  const r = importer(t);
  expect(r.out).toContain("the name palette.warm-32 belongs to #3a3020");
  expect(touched(t)).toEqual([]);
});

test("overlay inks, breakpoints, the focus ring and font stacks are imported", () => {
  const t = setup({
    color: { themes: TWO, tokens: [{ name: "highlight", value: { paper: "rgba(1, 2, 3, 0.5)" } }] },
    breakpoint: { tokens: [{ name: "breakpoint-sm", value: "42em" }] },
    focus: { tokens: [{ name: "focus-ring-width", value: "3px" }] },
    type: { families: { display: '"Jost", Futura, sans-serif' } },
  });
  const r = importer(t);
  expect(r.out).not.toContain("unknown");
  expect(doc(t, "light").overlay.highlight.$value).toMatchObject({ hex: "#010203", alpha: 0.5 });
  const base = doc(t, "base");
  expect(base.breakpoint.sm.$value).toEqual({ value: 42, unit: "em" });
  expect(base.focus.width.$value).toEqual({ value: 3, unit: "px" });
  expect(base.font.display.$value).toEqual(["Jost", "Futura", "sans-serif"]);
});

test("an edit the importer does not write is reported", () => {
  const tokens = [{ name: "syntax-keyword-weight", value: "700" }];
  const groups = [{ family: "body", styles: [{ name: "h1" }] }];
  const t = setup({
    color: { themes: TWO, tokens: [] }, syntaxEmphasis: { tokens }, type: { groups },
  });
  const r = importer(t);
  expect(r.out).toContain("derived, not written: syntax-keyword-weight: artifact 700, repo 600");
  expect(r.out).toContain("not written: type.style.h1: family {font.display} → {font.body}");
  expect(touched(t)).toEqual([]);
});

test("a type value that is not a number, or a font name that is code, stops the import", () => {
  const bad = [
    { groups: [{ styles: [{ name: "h1", lineHeight: "1.6; --color-bg: red" }] }] },
    { groups: [{ styles: [{ name: "h1", fontWeight: "500" }] }] },
    { groups: [{ styles: [{ name: "h1", fontWeight: 1200 }] }] },
    { families: { display: "Jost; } :root { --color-bg: red" } },
  ];
  for (const type of bad) {
    const t = setup({ color: { themes: TWO, tokens: [] }, type });
    expect(importer(t).status).toBe(1);
    expect(touched(t)).toEqual([]);
  }
});

test("a type style that gives only a weight or a line height is applied", () => {
  const base = JSON.parse(readFileSync(`${project}/tokens/base.tokens.json`, "utf8"));
  const name = Object.keys(base.type.style).find((k) => !k.startsWith("$"))!;
  const was = base.type.style[name].$value;
  const styles = [{ name, fontWeight: was.fontWeight === 700 ? 600 : 700, lineHeight: 1.9 }];
  const t = setup({ color: { themes: TWO, tokens: [] }, type: { groups: [{ styles }] } });
  const r = importer(t);
  expect(r.status).toBe(0);
  expect(r.out).not.toContain("unknown");
  const now = JSON.parse(readFileSync(`${t}/tokens/base.tokens.json`, "utf8")).type.style[name];
  expect(now.$value.fontWeight).toBe(styles[0].fontWeight);
  expect(now.$value.lineHeight).toBe(1.9);
  expect(now.$value.fontSize).toEqual(was.fontSize);
});

test("every script treats -h as --help and runs no action", () => {
  for (const script of ["solve-palette.mjs", "generate.mjs", "tokens-import.mjs"]) {
    const t = makeTree();
    trees.push(t);
    const dark = `${t}/tokens/dark.tokens.json`;
    const before = readFileSync(dark, "utf8");
    const a = run(t, script, ["-h"]);
    const b = run(t, script, ["--help"]);
    expect([script, a.status, a.out]).toEqual([script, 0, b.out]);
    expect(readFileSync(dark, "utf8")).toBe(before);
  }
});

test("a role that only follows the edited role does not block the edit", () => {
  const label = { paper: "#7a0000" };
  const t = setup({ color: { themes: TWO, tokens: [{ name: "label", value: label }] } });
  const r = importer(t);
  expect(r.out).toContain("color.label (light): #8a5300 → #7a0000");
  expect(r.out).toContain("moves along: color.link-underline-hover (light)");
  expect(touched(t)).toEqual(["light"]);
});
