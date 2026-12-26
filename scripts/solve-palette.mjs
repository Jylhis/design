// solve-palette.mjs — solve colour roles to the contrast they must hold.
// Usage: bun scripts/solve-palette.mjs [--dry-run] [-h | --help] [--version]
//   --dry-run  print the solved values, write nothing.
// Most roles are seeds set by hand (or imported from the Design System
// artifact). A role listed in SOLVE keeps its hue and chroma, and its OKLCH
// lightness moves until the named ink on it reaches the target ratio. A role holds no colour
// of its own: the solver follows its alias chain to the primitive (the `palette` group) and
// solves that; the primitive takes the name of its new colour, in the mode file and its contrast
// layer. A role that follows the solved role moves with it. The solver refuses a chain with a
// role-to-role hop, and a change to a primitive that another role holds itself (a value that
// already holds is not a change).
// Platform templates name roles, so they follow. Run the generator and the validators after.
const { readFileSync, writeFileSync } = globalThis.process.getBuiltinModule("node:fs");
const { join } = globalThis.process.getBuiltinModule("node:path");
import { cli } from "./lib/cli.mjs";
import { load, root } from "./lib/source.mjs";
import { colorValue } from "./lib/artifact-import.mjs";
import { contrast, roleMap } from "./lib/emit.mjs";
import { hexToOklch, primitiveName, solveLightness } from "./lib/color.mjs";
import { MODES, baseMode } from "./lib/tokens.mjs";

const { "dry-run": dry } = cli({
  script: "solve-palette.mjs",
  summary: "solve colour roles to their contrast targets.",
  usage: "[--dry-run]",
  options: { "--dry-run": "flag" },
});

// mode → role → [ink role, ratio, side of the ink the role sits on].
const SOLVE = {
  // Amber selection: muted text keeps 4.7:1 on the selected row.
  dark: { "selection-bg": ["text-muted", 4.7, "darker"] },
};

const fail = (msg) => {
  console.error(`solve-palette.mjs: ${msg}`);
  process.exit(1);
};
const file = (m) => join(root, "tokens", `${m}.tokens.json`);

// The primitive a role holds directly in `mode` and the other roles that hold it themselves, or
// a failure naming why the role cannot be solved.
const primitiveOf = (theme, mode, role) => {
  const hops = theme.chains[mode][role];
  if (!hops) fail(`${mode}: no role ${role}`);
  if (hops.length !== 1 || !hops[0].startsWith("palette."))
    fail(`${mode} ${role} follows ${hops.join(" → ") || "a literal"}; solve the role it ends at`);
  const name = hops[0].slice("palette.".length);
  // Contexts that see the primitive: the mode and its contrast variant.
  const sharedWith = [];
  for (const m of MODES.filter((x) => baseMode(x) === mode && name in theme.primitives[x]))
    for (const [other, chain] of Object.entries(theme.chains[m]))
      if (other !== role && chain[0] === hops[0]) sharedWith.push(`${m} ${other}`);
  return { name, sharedWith };
};

const { theme } = load();
let changed = 0;
for (const [mode, roles] of Object.entries(SOLVE)) {
  const layers = [mode, `${mode}-contrast`];
  const original = layers.map((m) => readFileSync(file(m), "utf8"));
  let texts = original;
  const hexOf = (role) => roleMap(theme)[role][mode];
  for (const [role, [ink, target, side]] of Object.entries(roles)) {
    const { name, sharedWith } = primitiveOf(theme, mode, role);
    const was = theme.primitives[mode][name].hex;
    const { H, C } = hexToOklch(was);
    const r = solveLightness(hexOf(ink), H, C, target, side, contrast);
    if (!r) fail(`${mode}: no ${side} ${role} reaches ${target}:1 under ${ink}`);
    const ratio = contrast(hexOf(ink), r.hex).toFixed(2);
    const next = primitiveName(r.hex);
    console.log(`${mode} ${role}: palette.${name} ${was} → palette.${next} ${r.hex} (${ink} ${ratio}:1)`);
    if (r.hex === was) continue;
    if (sharedWith.length)
      fail(`${mode}: ${sharedWith[0]} also holds palette.${name}; it is shared, change it by hand`);
    if (next !== name && layers.some((m) => next in theme.primitives[m]))
      fail(`${mode}: palette.${next} is another colour; change palette.${name} by hand`);
    changed++;
    texts = texts.map((text) => {
      const doc = JSON.parse(text.replaceAll(`"{palette.${name}}"`, `"{palette.${next}}"`));
      doc.palette = Object.fromEntries(
        Object.entries(doc.palette).map(([k, v]) =>
          k === name ? [next, { ...v, $value: colorValue({ hex: r.hex }) }] : [k, v],
        ),
      );
      return JSON.stringify(doc, null, 2) + "\n";
    });
  }
  if (!dry)
    layers.forEach((m, i) => texts[i] !== original[i] && writeFileSync(file(m), texts[i]));
}
if (!changed) console.log("no changes");
console.log("next: just generate && just validate");
