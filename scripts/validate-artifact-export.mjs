// validate-artifact-export.mjs: an export into an existing artifact folder
// replaces the exported files and keeps the files the artifact owns
// (project/design-system.json). With mandoc on PATH it also runs the real
// exporter over a seeded folder. Without mandoc the script fails, because the README
// heading and table checks would not run. DESIGN_SKIP_MANDOC=1 skips them with a
// loud notice; inside a Nix build (NIX_BUILD_TOP set) the skip is never allowed.
// The tokens round trip never needs mandoc: the tokens.json builder runs
// directly, and tokens-import --dry-run must report "no changes" on its output.
// A sample built from the tokens proves the theme ids, bare names, aliases and unknown names.
// Usage: bun scripts/validate-artifact-export.mjs [-h | --help] [--version]
const { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } =
  globalThis.process.getBuiltinModule("node:fs");
const { tmpdir } = globalThis.process.getBuiltinModule("node:os");
const { dirname, join } = globalThis.process.getBuiltinModule("node:path");
const { spawnSync } = globalThis.process.getBuiltinModule("node:child_process");
import { cli } from "./lib/cli.mjs";
import { THEME_ID_SETS } from "./lib/artifact-import.mjs";
import { artifactSample } from "./lib/artifact-sample.mjs";
import { ARTIFACT_OWNED, buildTokens, clearProject, modeThemes } from "./lib/artifact.mjs";
import { load, root } from "./lib/source.mjs";
import { emitTokensCss } from "./lib/emit.mjs";
import { MODES } from "./lib/tokens.mjs";

cli({
  script: "validate-artifact-export.mjs",
  summary: "the artifact export keeps project/design-system.json.",
  details:
    "Needs mandoc on PATH; without it the script exits 1. DESIGN_SKIP_MANDOC=1 skips the\n" +
    "full export and its README checks and exits 0. A Nix build (NIX_BUILD_TOP set) must\n" +
    "provide mandoc: the variable is ignored there.",
});

let errors = 0;
const err = (m) => {
  console.error(`ERROR: ${m}`);
  errors++;
};
const INDEX = '{ "fixture": "the artifact\'s own index" }\n';

// Fixture: an artifact folder after an earlier export, plus its own index.
const seed = (out) => {
  const put = (p, body) => {
    mkdirSync(dirname(join(out, "project", p)), { recursive: true });
    writeFileSync(join(out, "project", p), body);
  };
  put("design-system.json", INDEX);
  put("stale.txt", "left by an older export\n");
  put("components/Retired/README.md", "# Retired\n");
};
const expectKept = (out, when) => {
  const index = join(out, "project", "design-system.json");
  if (!existsSync(index)) return err(`${when}: project/design-system.json was deleted`);
  if (readFileSync(index, "utf8") !== INDEX) err(`${when}: project/design-system.json changed`);
};
const expectGone = (out, when) => {
  for (const p of ["stale.txt", "components/Retired"])
    if (existsSync(join(out, "project", p))) err(`${when}: stale project/${p} survived`);
};

const importDry = (file) =>
  spawnSync(process.execPath, ["scripts/tokens-import.mjs", file, "--dry-run"], {
    cwd: root,
    encoding: "utf8",
  });

// Export tokens.json without mandoc, import it back, and expect nothing to change.
const roundTrip = (temp) => {
  const { core, theme } = load();
  const base = JSON.parse(readFileSync(join(root, "tokens", "base.tokens.json"), "utf8"));
  const tokens = buildTokens({ core, theme, fonts: [], sha: "test", date: "1970-01-01", base });
  const bare = Object.entries(tokens)
    .filter(([, v]) => Array.isArray(v?.tokens))
    .flatMap(([k, v]) => v.tokens.filter((t) => !t.usage).map((t) => `${k}.${t.name}`));
  if (bare.length) err(`tokens.json entries with no usage note: ${bare.join(", ")}`);
  const names = tokens.color.themes.map((t) => t.name).join();
  const want = modeThemes(theme).map((t) => t.name).join();
  if (names !== want) err(`themes are ${names}, expected ${want} from the theme meta`);
  for (const family of ["borderWidth", "layout", "zIndex"])
    if (!tokens[family]?.tokens?.length) err(`tokens.json has no ${family} section`);
  const prose = tokens.type.groups.find((g) => g.name === "Prose");
  if (!tokens.type.families.prose || !prose?.styles.some((s) => s.name === "prose"))
    err("tokens.json has no prose family or Prose type group");
  const file = join(temp, "tokens.json");
  writeFileSync(file, JSON.stringify(tokens));
  const r = importDry(file);
  if (r.status !== 0 || !r.stdout.includes("no changes"))
    err(`round trip: tokens-import reported changes or failed:\n${r.stdout}${r.stderr}`);
};

// The sample imports cleanly under every set of theme ids, glow is unknown, and an edit to one
// palette is reported for that palette.
const sampleCases = (temp) => {
  const file = join(temp, "sample.json");
  const dryRun = (sample) => {
    writeFileSync(file, JSON.stringify(sample));
    return importDry(file);
  };
  for (const ids of THEME_ID_SETS) {
    const label = `sample ${ids.join()}`;
    const sample = artifactSample(ids);
    const bg = sample.color.tokens.find((t) => t.name === "bg");
    const r = dryRun(sample);
    if (r.status !== 0 || !r.stdout.includes("no changes") || r.stdout.includes("not written:"))
      err(`${label}: expected "no changes":\n${r.stdout}${r.stderr}`);
    if (!/unknown, not imported: glow\n/.test(r.stdout))
      err(`${label}: glow is not the one unknown name:\n${r.stdout}`);
    const last = MODES[ids.length - 1];
    bg.value[ids.at(-1)] = "#010101";
    if (!dryRun(sample).stdout.includes(`color.bg (${last})`))
      err(`${label}: an edited bg of ${ids.at(-1)} was not reported`);
    bg.value[ids[0]] = "hsl(0 0% 100%)";
    const bad = dryRun(sample);
    if (bad.status !== 1 || !bad.stderr.includes("bg (light)"))
      err(`${label}: an hsl() colour was not rejected with an error`);
  }
};

let skipped = "";
const temp = mkdtempSync(join(tmpdir(), "jylhis-design-artifact-"));
try {
  if (!ARTIFACT_OWNED.includes("design-system.json"))
    err("design-system.json is not listed as artifact-owned");

  const unit = join(temp, "unit");
  seed(unit);
  clearProject(join(unit, "project"));
  expectKept(unit, "clearProject");
  expectGone(unit, "clearProject");
  clearProject(join(temp, "fresh", "project"));
  if (!existsSync(join(temp, "fresh", "project")))
    err("clearProject: no project/ for a fresh export");

  roundTrip(temp);
  sampleCases(temp);

  if (spawnSync("mandoc", ["-V"]).error) {
    const none = "mandoc not on PATH; the full export and the README checks did not run";
    if (process.env.NIX_BUILD_TOP)
      err(`${none}. A Nix build must provide mandoc (add pkgs.mandoc to nativeBuildInputs).`);
    else if (process.env.DESIGN_SKIP_MANDOC === "1") skipped = none;
    else err(`${none}. Install mandoc, or set DESIGN_SKIP_MANDOC=1 to skip them knowingly.`);
  } else {
    const full = join(temp, "full");
    seed(full);
    const r = spawnSync(process.execPath, ["scripts/artifact-export.mjs", "--out", full], {
      cwd: root,
      encoding: "utf8",
    });
    if (r.status !== 0) err(`artifact-export.mjs failed: ${r.stderr}`);
    expectKept(full, "artifact-export.mjs");
    expectGone(full, "artifact-export.mjs");
    if (!existsSync(join(full, "project", "tokens.json")))
      err("artifact-export.mjs: project/tokens.json not written");
    else if (!importDry(join(full, "project", "tokens.json")).stdout.includes("no changes"))
      err("artifact-export.mjs: tokens-import reports changes on the exported tokens.json");
    const read = (p) => (existsSync(join(full, p)) ? readFileSync(join(full, p), "utf8") : "");
    const body = read("project/README.md");
    const lines = body.split("\n");
    for (const want of ["## Values", "# Components", "## Keyboard", "# Terminal", "## Terminal tools", "# Voice"])
      if (!lines.includes(want)) err(`artifact-export.mjs: README.md has no "${want}" heading`);
    for (const gone of ["# NAME", "# FILES", "# ENVIRONMENT", "## Token guard", "## Changing a token"])
      if (lines.includes(gone)) err(`artifact-export.mjs: README.md keeps the maintainer heading "${gone}"`);
    if (/^DESIGN[\w-]*\(7\)/m.test(body)) err("artifact-export.mjs: README.md keeps a man page header line");
    if (!/^\| \*\*Slot\*\* \| \*\*Name\*\* \| \*\*Paper\*\* \| \*\*Amber\*\* \|$/m.test(body))
      err("artifact-export.mjs: README.md has no ANSI table");
    for (const [file, title] of [["philosophy.md", "Philosophy"], ["desktop.md", "Desktop"]])
      if (!read(`project/${file}`).startsWith(`# ${title}\n`))
        err(`artifact-export.mjs: project/${file} does not open with "# ${title}"`);
    const css = read("project/tokens.css");
    if (!/^\/\* .+ generated from tokens\.json \*\/\n/.test(css))
      err("artifact-export.mjs: project/tokens.css line 1 is not the page's generated marker");
    for (const t of modeThemes(load().theme))
      if (!css.includes(`[data-theme="${t.id}"]`)) err(`artifact-export.mjs: tokens.css has no ${t.id} block`);
    // The system's stylesheet is in it whole: the bundle's runtime switches palettes by
    // data-mode and data-contrast, and print is Paper.
    const system = emitTokensCss(load().core, load().theme).trim();
    if (!css.includes(system)) err("artifact-export.mjs: tokens.css does not carry the system's tokens.css");
    // Every property bundle.css reads is declared by it or by tokens.css. --ds-* are the
    // components' own inline properties, set per element.
    const bundle = read("project/components/bundle.css");
    const declared = new Set([...(bundle + css).matchAll(/(--[\w-]+):/g)].map((m) => m[1]));
    const unset = [...new Set([...bundle.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))].filter(
      (v) => !v.startsWith("--ds-") && !declared.has(v),
    );
    if (unset.length) err(`artifact-export.mjs: bundle.css reads ${unset.length} undeclared properties: ${unset.join(" ")}`);
    const icons = readdirSync(join(root, "icons")).filter((f) => f.endsWith(".svg"));
    const uploads = existsSync(join(full, "uploads", "Icons")) ? readdirSync(join(full, "uploads", "Icons")) : [];
    if (uploads.length !== icons.length) err(`artifact-export.mjs: ${uploads.length} icon uploads, ${icons.length} icons`);
    if (!read("project/assets/Icons/README.md").includes(`Set (${icons.length}):`))
      err("artifact-export.mjs: project/assets/Icons/README.md does not list every icon");
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}

if (errors) {
  console.error(`${errors} error(s)`);
  process.exit(1);
}
console.log("ok: the artifact export keeps project/design-system.json; tokens round trip clean");
if (skipped) console.log(`SKIPPED (DESIGN_SKIP_MANDOC=1): ${skipped}`);
