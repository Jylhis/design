// validate-artifact-export.mjs: an export into an existing artifact folder
// replaces the exported files and keeps the files the artifact owns
// (project/design-system.json). With mandoc on PATH it also runs the real
// exporter over the fixture. Without mandoc the script fails, because the README
// heading and table checks would not run. DESIGN_SKIP_MANDOC=1 skips them with a
// loud notice; inside a Nix build (NIX_BUILD_TOP set) the skip is never allowed.
// The tokens round trip never needs mandoc: the tokens.json builder runs
// directly, and tokens-import --dry-run must report "no changes" on its output.
// A small paper/amber fixture proves the v3 names, aliases and unknown names.
// Usage: bun scripts/validate-artifact-export.mjs [-h | --help] [--version]
const { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } =
  globalThis.process.getBuiltinModule("node:fs");
const { tmpdir } = globalThis.process.getBuiltinModule("node:os");
const { dirname, join } = globalThis.process.getBuiltinModule("node:path");
const { spawnSync } = globalThis.process.getBuiltinModule("node:child_process");
import { ARTIFACT_OWNED, buildTokens, clearProject, modeThemes } from "./lib/artifact.mjs";
import { load, root, version } from "./lib/source.mjs";

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
  console.log(
    "validate-artifact-export.mjs: the artifact export keeps project/design-system.json.\n" +
      "Usage: bun scripts/validate-artifact-export.mjs [-h | --help] [--version]\n" +
      "Needs mandoc on PATH; without it the script exits 1. DESIGN_SKIP_MANDOC=1 skips the\n" +
      "full export and its README checks and exits 0. A Nix build (NIX_BUILD_TOP set) must\n" +
      "provide mandoc: the variable is ignored there.",
  );
  process.exit(0);
}
if (args.includes("--version")) {
  console.log(version());
  process.exit(0);
}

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
  const chart = tokens.color.tokens.find((t) => t.name === "color-chart-1");
  if (chart && /^Ramp step/.test(chart.usage)) err("color-chart-1 is described as a ramp step");
  const names = tokens.color.themes.map((t) => t.name).join();
  const want = modeThemes(theme).map((t) => t.name).join();
  if (names !== want) err(`themes are ${names}, expected ${want} from the theme meta`);
  for (const family of ["borderWidth", "layout", "zIndex"])
    if (!tokens[family]?.tokens?.length) err(`tokens.json has no ${family} section`);
  const file = join(temp, "tokens.json");
  writeFileSync(file, JSON.stringify(tokens));
  const r = importDry(file);
  if (r.status !== 0 || !r.stdout.includes("no changes"))
    err(`round trip: tokens-import reported changes or failed:\n${r.stdout}${r.stderr}`);
};

// The v3 sample: bare paper/amber names import cleanly, glow is unknown.
const fixtureCases = (temp) => {
  const sample = join(root, "scripts", "fixtures", "artifact-v3-sample.json");
  const r = importDry(sample);
  if (r.status !== 0 || !r.stdout.includes("no changes"))
    err(`v3 sample: expected "no changes":\n${r.stdout}${r.stderr}`);
  if (!/unknown, not imported: .*\bglow\b/.test(r.stdout))
    err(`v3 sample: glow not reported as unknown:\n${r.stdout}`);
  const edited = JSON.parse(readFileSync(sample, "utf8"));
  edited.color.tokens[0].value.paper = "#fff";
  const file = join(temp, "edited.json");
  writeFileSync(file, JSON.stringify(edited));
  if (!importDry(file).stdout.includes("color.bg (light)"))
    err("v3 sample: an edited bg (#fff) was not reported");
  edited.color.tokens[0].value.paper = "hsl(0 0% 100%)";
  writeFileSync(file, JSON.stringify(edited));
  const bad = importDry(file);
  if (bad.status !== 1 || !bad.stderr.includes("bg (light)"))
    err("v3 sample: an hsl() colour was not rejected with an error");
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
  fixtureCases(temp);
  for (const ids of [
    ["paper", "amber", "paper-contrast", "amber-contrast"],
    ["light", "dark", "light-contrast", "dark-contrast"],
  ]) {
    const sample = JSON.parse(readFileSync(join(root, "scripts/fixtures/artifact-v3-contrast.json"), "utf8"));
    const old = sample.color.themes.map((t) => t.id);
    sample.color.themes.forEach((t, i) => t.id = ids[i]);
    for (const t of sample.color.tokens)
      if (typeof t.value === "object")
        t.value = Object.fromEntries(old.map((id, i) => [ids[i], t.value[id]]));
    const file = join(temp, "contrast.json");
    writeFileSync(file, JSON.stringify(sample));
    const result = importDry(file);
    if (result.status || !result.stdout.includes("no changes") || result.stdout.includes("derived,"))
      err("four-theme fixture failed: " + result.stdout + result.stderr);
    sample.color.tokens[0].value[ids[3]] = "#010101";
    writeFileSync(file, JSON.stringify(sample));
    if (!importDry(file).stdout.includes("color.bg (dark-contrast)"))
      err("contrast import did not report a changed sparse seed");
  }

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
    const readme = join(full, "project", "README.md");
    const body = existsSync(readme) ? readFileSync(readme, "utf8") : "";
    for (const want of ["# design-components(7)", "### Keyboard", "# design-terminal(7)", "### Terminal tools", "# design-voice(7)", "### Voice"])
      if (!body.split("\n").includes(want)) err(`artifact-export.mjs: README.md has no "${want}" heading`);
    if (!/^\| \*\*Slot\*\* \| \*\*Name\*\* \| \*\*Paper\*\* \| \*\*Amber\*\* \|$/m.test(body))
      err("artifact-export.mjs: README.md has no ANSI table");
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
