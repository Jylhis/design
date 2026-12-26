// validate-a11y-css.mjs — CSS accessibility checks: every file that animates
// carries a prefers-reduced-motion guard; outline:none only with a
// :focus-visible replacement; a bevel only on a pressable or a field; no raw size.
// Usage: bun scripts/validate-a11y-css.mjs [-h | --help] [--version]
import { cli } from "./lib/cli.mjs";
import { hasUniversalMotionGuard } from "./lib/css-scan.mjs";
import { bevelProblems, rawSizeProblems } from "./lib/css-rules.mjs";
import { at, load } from "./lib/source.mjs";
const { readFileSync, readdirSync, statSync } = globalThis.process.getBuiltinModule("node:fs");
const { join } = globalThis.process.getBuiltinModule("node:path");

cli({
  script: "validate-a11y-css.mjs",
  summary: "reduced-motion, focus-visible, bevel and size checks on project CSS.",
});

const files = [];
let errors = 0;
const err = (f, m) => {
  console.error(`ERROR: ${f}: ${m}`);
  errors++;
};
const collect = (dir) => {
  try {
    for (const f of readdirSync(at(dir))) {
      const p = join(dir, f);
      if (statSync(at(p)).isDirectory()) {
        collect(p);
      } else if (f.endsWith(".css")) files.push(p);
    }
  } catch (e) {
    if (e.code !== "ENOENT") err(dir, `cannot read: ${e.message}`);
  }
};
for (const f of readdirSync(at())) if (f.endsWith(".css")) files.push(f);
collect("components");
collect("platforms/shadcn");
collect("platforms/gtk");
collect("platforms/starlight");

// The universal prefers-reduced-motion guard in colors_and_type.css neutralises
// motion across every first-party surface (a `* { transition-duration: … !important }`
// block imported by styles.css), so component CSS need not each repeat
// it. If that block is ever removed, this check fails loudly rather than silently
// leaving those surfaces unguarded.
const guardSrc = "colors_and_type.css";
let universalGuard = false;
try {
  universalGuard = hasUniversalMotionGuard(readFileSync(at(guardSrc), "utf8"));
} catch (e) {
  if (e.code !== "ENOENT") err(guardSrc, `cannot read: ${e.message}`);
}
if (!universalGuard)
  err(
    guardSrc,
    "universal prefers-reduced-motion guard (`* { transition-duration: … !important }`) is missing — first-party motion is no longer neutralised",
  );

// Sheets whose every size and ratio comes from a token (design(7), constraint 6).
const TOKEN_SIZED = [
  "components/components.css",
  "elements.css",
  "colors_and_type.css",
  "motion.css",
];
const BREAKPOINTS = Object.values(load().core.breakpoints).filter((v) => /^[0-9]/.test(v));

for (const f of files) {
  const t = readFileSync(at(f), "utf8");
  // Platform sheets style the controls of their own toolkit.
  if (!f.startsWith("platforms/"))
    for (const { line, message } of bevelProblems(t)) err(`${f}:${line}`, message);
  if (TOKEN_SIZED.includes(f))
    for (const { line, message } of rawSizeProblems(t, BREAKPOINTS)) err(`${f}:${line}`, message);
  const animates = /(^|[^-])(animation|transition)\s*:/m.test(t);
  const guarded = /prefers-reduced-motion/.test(t);
  // motion.css owns its guard; first-party component CSS and elements.css (which
  // always loads beside it) are covered by the one universal guard in
  // colors_and_type.css (checked above).
  const firstPartyCovered =
    universalGuard && (f.startsWith("components") || f === "elements.css");
  // GTK has its own switch for reduced motion, gtk-enable-animations, which stops transitions.
  const gtk = f.startsWith("platforms/gtk/");
  if (animates && !guarded && !firstPartyCovered && !gtk)
    err(f, "declares animation/transition without a prefers-reduced-motion guard");
  if (/outline\s*:\s*none/.test(t) && !/:focus-visible/.test(t))
    err(f, "outline: none without a :focus-visible replacement");
  // Shadow doctrine: one elevation token. --shadow-float is for what leaves
  // the flow (design(7) Elevation). Inset rings are outlines drawn as shadows.
  for (const m of t.matchAll(/(?:^|[{;])\s*box-shadow\s*:\s*([^;}]+)/gm)) {
    const v = m[1].trim();
    if (v === "none" || v.startsWith("inset") || /--shadow-float\b/.test(v)) continue;
    err(f, `box-shadow "${v.slice(0, 40)}" is not a --shadow-* token`);
  }
}
if (errors) {
  console.error(`${errors} error(s) across ${files.length} files`);
  process.exit(1);
}
console.log(`ok — ${files.length} CSS files pass`);
