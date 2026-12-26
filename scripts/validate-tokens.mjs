// validate-tokens.mjs — schema, grouping, WCAG contrast, and CSS var resolution
// for the theming framework (tokens/*.tokens.json + the generated tokens.css).
// Usage: bun scripts/validate-tokens.mjs [-h | --help] [--version]
const { readFileSync } = globalThis.process.getBuiltinModule("node:fs");
import { cli } from "./lib/cli.mjs";
import {
  TARGETS,
  claimContrast,
  contrast,
  emitGtkCss,
  gtkContrastTail,
  hexToRgb,
  roleMap,
  templateProblems,
  templateRoles,
} from "./lib/emit.mjs";
import { at, load } from "./lib/source.mjs";
import { namedColours } from "./lib/colour-names.mjs";
import { hexToOklch, oklabFromHex } from "./lib/color.mjs";
import { MODES } from "./lib/tokens.mjs";
import { BASE16 } from "./lib/terminal.mjs";
import { contrastProblems, sizeProblems } from "./lib/floors.mjs";
import { paletteProblems } from "./lib/palette-checks.mjs";
import {
  claimProblems,
  descriptionProblems,
  hexComponentProblems,
  keyParityProblems,
  primitiveSourceProblems,
} from "./lib/source-checks.mjs";

const deltaE = (a, b) => {
  const [x, y] = [oklabFromHex(a), oklabFromHex(b)];
  return Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b);
};

// `url(` to its matching `)`: a quoted argument ends at its closing quote, and a `)` inside
// the quotes or after a backslash does not close the span.
const blankUrls = (text) => {
  let out = "";
  for (let i = 0; i < text.length; ) {
    const open = /url\(/gi;
    open.lastIndex = i;
    const m = open.exec(text);
    if (!m) return out + text.slice(i);
    let j = m.index + m[0].length;
    while (j < text.length && text[j] !== ")") {
      const c = text[j];
      if (c === '"' || c === "'") {
        j++;
        while (j < text.length && text[j] !== c) j += text[j] === "\\" ? 2 : 1;
      } else if (c === "\\") j++;
      j++;
    }
    const end = Math.min(j + 1, text.length);
    out += text.slice(i, m.index) + " ".repeat(end - m.index);
    i = end;
  }
  return out;
};

cli({
  script: "validate-tokens.mjs",
  summary: "validate tokens/*.tokens.json + tokens.css.",
});

let errors = 0;
const err = (m) => {
  console.error(`ERROR: ${m}`);
  errors++;
};
const HEX = /^#[0-9a-f]{6}$/i;
// A colour written out in a template: any hex length CSS accepts, a 0xaarrggbb literal, a colour
// function with a number in it, or Hyprland's rgb(rrggbb) and rgba(rrggbbaa).
const LITERAL_COLOUR =
  /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z_-])|\b0x(?:[0-9a-f]{8}|[0-9a-f]{6})\b|\b(?:rgba?|hsla?|hwb|(?:ok)?l(?:ab|ch))\(\s*[-+0-9.]|\brgba?\(\s*(?:[0-9a-f]{8}|[0-9a-f]{6})\s*\)|\bcolor\(\s*(?:srgb|display-p3|a98|prophoto|rec2020|xyz)/gi;
const literalColours = (path, text) => {
  const scanned = blankUrls(text);
  return [...[...scanned.matchAll(LITERAL_COLOUR)].map(([lit]) => lit), ...namedColours(path, scanned)];
};

// The token files as written, for the checks that read them before alias resolution.
const SOURCE_FILES = ["base", "light", "dark", "light-contrast", "dark-contrast"];
const sourceText = Object.fromEntries(
  SOURCE_FILES.map((f) => [f, readFileSync(at(`tokens/${f}.tokens.json`), "utf8")]),
);
const sources = Object.fromEntries(
  Object.entries(sourceText).map(([f, text]) => [f, JSON.parse(text)]),
);
// tokens-import rewrites these files with JSON.stringify; any other form shows as a diff.
for (const [f, text] of Object.entries(sourceText))
  if (text !== JSON.stringify(sources[f], null, 2) + "\n")
    err(`tokens/${f}.tokens.json is not in JSON.stringify(x, null, 2) form (1.0 for 1?)`);
for (const check of [
  claimProblems,
  hexComponentProblems,
  keyParityProblems,
  primitiveSourceProblems,
  descriptionProblems,
])
  for (const problem of check(sources)) err(problem);

const { core, theme } = load();
const themes = { jylhis: theme };

// every colour role belongs to exactly one group; no group claims an unknown role
const grouped = new Map();
for (const [g, def] of Object.entries(core.groups))
  for (const r of def.members) {
    if (grouped.has(r)) err(`role "${r}" claimed by groups "${grouped.get(r)}" and "${g}"`);
    grouped.set(r, g);
  }

// One hex, one primitive per context: roles alias primitives (the `palette` group) or, by stated
// meaning, other roles, so a consumer's hex-to-role map still sees one value per role. Near-duplicate
// inks, names, dead inks and the colour-vision floor of the status colours are checked here too.
for (const problem of paletteProblems(theme)) err(problem);

for (const [slug, t] of Object.entries(themes)) {
  const roles = roleMap(t);
  // shadowFloat + destructive defined in both modes.
  for (const mode of MODES) {
    if (!HEX.test(t.palette?.destructive?.[mode] || ""))
      err(
        `${slug}: palette.destructive.${mode} is not a 6-digit hex (${t.palette?.destructive?.[mode]})`,
      );
    if (
      typeof t.shadowFloat?.[mode] !== "string" ||
      (!t.shadowFloat[mode].includes("box-shadow") && !/rgba?\(|\dpx/.test(t.shadowFloat[mode]))
    )
      err(`${slug}: shadowFloat.${mode} is not a shadow value`);
  }
  // One corner (7.0): the scale is none and default, and nothing else.
  for (const r of Object.keys(core.radii))
    if (!["none", "default", "notes"].includes(r)) err(`core.radii.${r}: a second corner radius`);
  for (const r of ["none", "default"])
    if (!core.radii[r]) err(`core.radii.${r} missing`);
  for (const [role, e] of Object.entries(roles)) {
    for (const mode of MODES) {
      if (!HEX.test(e[mode] || ""))
        err(`${slug}: ${role}.${mode} is not a 6-digit hex (${e[mode]})`);
    }
    if (!grouped.has(role) && !t.ansi.some((a) => a.name === role))
      err(`${slug}: role "${role}" is not registered in any base.tokens.json group`);
  }
  for (const r of grouped.keys()) {
    if (core.groups.spectrum.members.includes(r)) {
      if (!t.ansi.some((a) => a.name === r)) err(`${slug}: missing ANSI slot "${r}"`);
    } else if (!roles[r]) err(`${slug}: group member "${r}" is not defined by the theme`);
  }
  if (t.ansi.length !== 16) err(`${slug}: ANSI palette must have 16 slots, has ${t.ansi.length}`);
  // ANSI 11: the accent slot carries the signal in Amber only. In Paper the
  // signal is red and stays rare, so slot 11 is a true dark yellow that tools
  // colouring by ANSI name never paint red.
  const a11 = t.ansi.find((a) => a.name === "bright-yellow");
  if (a11) {
    if (a11.dark !== t.palette.primary.dark)
      err(`${slug}: ANSI 11 (${a11.dark}) must equal primary (${t.palette.primary.dark}) in dark mode`);
    const h = hexToOklch(a11.light).H;
    if (a11.light === t.palette.primary.light || h < 60 || h > 110)
      err(`${slug}: ANSI 11 (${a11.light}) must be a yellow (hue 60–110°), not primary, in light mode`);
    if (contrast(a11.light, t.palette.bg.light) < 4.5)
      err(`${slug}: ANSI 11 (${a11.light}) is below 4.5:1 on bg in light mode`);
  }
  // ANSI 15 (bright white) is the strongest terminal ink, and base16 consumers
  // paint base07 there: both hold body AAA (7:1) on bg and agree.
  const a15 = t.ansi.find((a) => a.name === "bright-white");
  const base07 = roles[BASE16[7]];
  for (const mode of MODES) {
    for (const [what, hex] of [
      ["ANSI 15", a15?.[mode]],
      [`base07 (${BASE16[7]})`, base07?.[mode]],
    ]) {
      const ratio = HEX.test(hex || "") ? contrast(hex, t.palette.bg[mode]) : 0;
      if (ratio < 7) err(`${slug}: ${what} on bg (${mode}) = ${ratio.toFixed(2)}:1, needs ≥ 7:1`);
    }
    if (!mode.endsWith("-contrast") && a15 && base07 && a15[mode].toLowerCase() !== base07[mode].toLowerCase())
      err(`${slug}: base07 (${base07[mode]}) must equal ANSI 15 (${a15[mode]}) in ${mode} mode`);
  }
  // The signal, the irreversible action and the error are three meanings; in Paper the first is a
  // red and in Amber the second sits next to one, so keep both apart from status-err in OKLab.
  for (const mode of MODES)
    for (const role of ["primary", "destructive"]) {
      const d = deltaE(t.palette[role][mode], t.status["status-err"][mode]);
      if (d < 0.08) err(`${slug}: ${role} and status-err too close in ${mode} (ΔE ${d.toFixed(3)})`);
    }
  // A claim with a tint measures fg on fg-at-tint over the ground (Alert bodies).
  for (const c of t.contrast || []) {
    const measured = claimContrast(c, roles, t.palette);
    const on = c.tint ? `${c.tint * 100}% ${c.fg} tint over ${c.bg}` : c.bg;
    if (!(measured >= c.min))
      err(
        `${slug}: contrast ${c.fg} on ${on} (${c.mode}) = ${measured.toFixed(2)}:1, ` +
          `claims ≥ ${c.min}:1`,
      );
  }
  // The floors the token files cannot lower: contrast by role and ground, foreground pairs, ANSI
  // slots, the steps of ink without hue, control and type sizes, focus and motion.
  for (const problem of [...contrastProblems(t), ...sizeProblems(core)]) err(`${slug}: ${problem}`);
}

// The GTK rules are written in emit.mjs, so the template scan below does not read them.
for (const lit of literalColours("jylhis.css", emitGtkCss(theme, "template")))
  err(`gtk rules in scripts/lib/emit.mjs: literal ${lit}; name the role as {{token:<role>}}`);

// Platform templates: colours are placeholders, never literals, and every
// placeholder names a role or a dimension that the tokens define.
for (const [ref] of TARGETS) {
  const text = readFileSync(at(ref), "utf8");
  for (const lit of literalColours(ref, text))
    err(`${ref}: literal ${lit}; name the role as {{token:<role>}}`);
  for (const mode of MODES)
    for (const [raw, problem] of templateProblems(text, core, theme, mode))
      err(`${ref}: ${raw} ${problem} (${mode})`);
}

// The GTK template fills to each mode's sheet byte for byte, before the tail of a contrast
// sheet: a desktop's runtime theme layer recolours GTK by filling it instead of swapping hexes.
{
  const tpl = emitGtkCss(theme, "template");
  for (const mode of MODES) {
    const roles = templateRoles(theme, mode);
    const filled = tpl
      .replace(/\{\{shade\}\}/g, () => {
        const [r, g, b] = hexToRgb(roles.text);
        return `rgba(${r}, ${g}, ${b}, 0.08)`;
      })
      .replace(/\{\{token:([a-z0-9-]+)\}\}/g, (_, role) => roles[role]);
    if (filled + gtkContrastTail(theme, mode) !== emitGtkCss(theme, mode))
      err(`gtk template does not fill to the ${mode} sheet`);
  }
}

// tokens.css: every var() it references must be defined in it
const css = readFileSync(at("tokens.css"), "utf8");
const defined = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
for (const [, ref] of css.matchAll(/var\((--[a-z0-9-]+)/g))
  if (!defined.has(ref)) err(`tokens.css references undefined ${ref}`);
// The mode scope rule sits in ds.base, and ds.base is the first rule, so it is
// the lowest layer: unlayered rules and later layers (utilities) beat it.
const firstRule = css.replace(/\/\*[\s\S]*?\*\//g, "").trim().split(/[;{]/)[0];
if (firstRule.trim() !== "@layer ds.base")
  err(`tokens.css must open with "@layer ds.base;", opens with "${firstRule.trim()}"`);
if (!/@layer ds\.base \{\s*:where\(\[data-mode\]\) \{/.test(css))
  err("tokens.css: the :where([data-mode]) scope rule is not inside @layer ds.base");

if (errors) {
  console.error(`${errors} error(s)`);
  process.exit(1);
}
console.log("ok — tokens validated");
