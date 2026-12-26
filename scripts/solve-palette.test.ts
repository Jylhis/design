import { afterEach, expect, test } from "bun:test";
import { readFileSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { primitiveName } from "./lib/color.mjs";
import { drop, makeTree, run } from "./test-support.ts";

const trees: string[] = [];
afterEach(() => trees.splice(0).forEach(drop));

const dated = (t: string) => {
  const old = new Date(2020, 0, 1);
  utimesSync(`${t}/tokens/dark.tokens.json`, old, old);
};
const written = (t: string) =>
  statSync(`${t}/tokens/dark.tokens.json`).mtime.getFullYear() !== 2020;

test("a solved palette that already holds is not rewritten", () => {
  const t = makeTree();
  trees.push(t);
  expect(run(t, "solve-palette.mjs").status).toBe(0);
  dated(t);
  const r = run(t, "solve-palette.mjs");
  expect(r.status).toBe(0);
  expect(r.out).toContain("no changes");
  expect(written(t)).toBe(false);
});

// The dark tree with selection-bg on white, so the solver has work to do.
const unsolved = (edit: (doc: any) => void = () => {}) => {
  const t = makeTree();
  trees.push(t);
  const path = `${t}/tokens/dark.tokens.json`;
  const doc = JSON.parse(readFileSync(path, "utf8"));
  doc.palette["warm-32"].$value.hex = "#ffffff";
  edit(doc);
  writeFileSync(path, JSON.stringify(doc, null, 2) + "\n");
  dated(t);
  return { t, path };
};

test("a role that follows the solved role moves with it, under the primitive's new name", () => {
  const { t, path } = unsolved();
  const r = run(t, "solve-palette.mjs");
  expect(r.err).toBe("");
  expect(r.status).toBe(0);
  const doc = JSON.parse(readFileSync(path, "utf8"));
  const name = doc.color["selection-bg"].$value.slice("{palette.".length, -1);
  expect(name).not.toBe("warm-32");
  expect(doc.palette["warm-32"]).toBeUndefined();
  expect(primitiveName(doc.palette[name].$value.hex)).toBe(name);
  expect(doc.color["accent-subtle"].$value).toBe("{color.selection-bg}");
});

test("a primitive another role holds itself is refused, not rewritten", () => {
  const { t } = unsolved((doc) => (doc.color["surface-raised"].$value = "{palette.warm-32}"));
  const r = run(t, "solve-palette.mjs");
  expect(r.status).toBe(1);
  expect(r.err).toContain("dark surface-raised also holds palette.warm-32; it is shared");
  expect(written(t)).toBe(false);
});
