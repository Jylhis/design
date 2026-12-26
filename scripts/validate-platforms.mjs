#!/usr/bin/env bun
// validate-platforms.mjs — measure the colour pairs that the platform files put on screen.
// Usage: bun scripts/validate-platforms.mjs [-h | --help] [--version]
import { cli } from "./lib/cli.mjs";
import { hyprlandProblems, pairProblems, platformPairs } from "./lib/platform-pairs.mjs";
import { at, load } from "./lib/source.mjs";
import { MODES } from "./lib/tokens.mjs";
const { readFileSync } = globalThis.process.getBuiltinModule("node:fs");

cli({
  script: "validate-platforms.mjs",
  summary:
    "measure the colour pairs of the desktop, editor and shell files.\n" +
    "Text wants 4.5:1, or 7:1 in the contrast modes. Borders, rings and cursors want 3:1.",
});

const { core, theme } = load();
const read = (path) => readFileSync(at(path), "utf8");
const problems = [];
let count = 0;
for (const mode of MODES) {
  const pairs = platformPairs(core, theme, mode, read);
  count += pairs.length;
  problems.push(...pairProblems(pairs, mode), ...hyprlandProblems(core, theme, mode, read));
}
if (problems.length) {
  for (const p of problems) console.error(`ERROR: ${p}`);
  process.exit(1);
}
console.log(`ok — ${count} platform colour pairs measured`);
