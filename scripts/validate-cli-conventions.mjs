// validate-cli-conventions.mjs — every script in scripts/ follows design-terminal(7) Terminal
// tools: --help, --version, errors to stderr, exit codes. Each script runs, so a flag that is
// only mentioned in its text does not count.
// Usage: bun scripts/validate-cli-conventions.mjs [-h | --help] [--version]
import { cli } from "./lib/cli.mjs";
import { at, version } from "./lib/source.mjs";
const { mkdtempSync, readdirSync, rmSync } = globalThis.process.getBuiltinModule("node:fs");
const { tmpdir } = globalThis.process.getBuiltinModule("node:os");
const { extname, join } = globalThis.process.getBuiltinModule("node:path");
const { spawn } = globalThis.process.getBuiltinModule("node:child_process");

cli({
  script: "validate-cli-conventions.mjs",
  summary: "CLI convention checks on every script in scripts/.",
});

const INTERPRETERS = { ".mjs": process.execPath, ".ts": process.execPath, ".sh": "bash", ".py": "python3" };
// Modules beside the scripts that are not commands.
const isCommand = (f) =>
  INTERPRETERS[extname(f)] && !f.endsWith(".test.ts") && f !== "test-support.ts";
const scripts = readdirSync(at("scripts")).filter(isCommand).sort();

// DESIGN_CLI_TIMEOUT_MS lets a test shorten the limit.
const LIMIT = Number(process.env.DESIGN_CLI_TIMEOUT_MS) || 20000;
// Each probe runs in a fresh temp dir and its own process group; a timeout kills the whole group.
const probe = (script, flags) =>
  new Promise((resolve) => {
    const cwd = mkdtempSync(join(tmpdir(), "design-cli-"));
    const child = spawn(INTERPRETERS[extname(script)], [at("scripts", script), ...flags], {
      cwd,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        // the group is already gone
      }
    }, LIMIT);
    const done = (status, failure) => {
      clearTimeout(timer);
      rmSync(cwd, { recursive: true, force: true });
      resolve({ status, stdout, stderr, timedOut, failure });
    };
    child.on("error", (e) => done(null, e.message));
    child.on("close", (code) => done(code));
  });

const usageError = (r, what) => {
  if (r.timedOut) return [`${what} timed out`];
  if (r.status !== 2) return [`${what} exits ${r.status}, not 2`];
  return /^usage:/im.test(r.stderr) ? [] : [`${what} prints no Usage: line to stderr`];
};

const check = async (f) => {
  const [help, short, versionRun] = await Promise.all(
    ["--help", "-h", "--version"].map((flag) => probe(f, [flag])),
  );
  if (help.failure) return [help.failure];
  const errors = [];
  const text = help.stdout.trim();
  for (const [flag, r] of [["--help", help], ["-h", short], ["--version", versionRun]]) {
    const out = r.stdout.trim();
    if (r.timedOut) errors.push(`${flag} timed out`);
    else if (r.status !== 0) errors.push(`${flag} exits ${r.status}`);
    else if (!out) errors.push(`${flag} prints nothing to stdout`);
    else if (flag === "--version" && out !== version())
      errors.push(`--version prints "${out.slice(0, 40)}", not ${version()}`);
    else if (flag === "-h" && out !== text) errors.push("-h prints other text than --help");
    else if (flag === "--help" && !out.includes(f)) errors.push("--help does not name the script");
    else if (flag === "--help" && !/^usage:/im.test(out)) errors.push("--help has no Usage: line");
  }
  // A script that cannot print its help would start its work on the next probes.
  if (errors.length) return errors;
  // A misspelt option must fail before any work starts.
  errors.push(...usageError(await probe(f, ["--no-such-option"]), "an unknown option"));
  // A required argument (a <placeholder> outside brackets) must fail when it is missing.
  const usage = /^usage:.*$/im.exec(text)[0].replace(/\[[^\]]*\]/g, "");
  if (/<[^>]+>/.test(usage)) errors.push(...usageError(await probe(f, []), "no argument"));
  return errors;
};

// A few scripts at a time: a loaded machine must not turn a slow start into a timeout.
const results = [];
const queue = scripts.entries();
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (const [i, f] of queue) results[i] = await check(f);
  }),
);
const errors = results.flatMap((r, i) => r.map((m) => `scripts/${scripts[i]}: ${m}`));
if (errors.length) {
  for (const e of errors) console.error(`ERROR: ${e}`);
  console.error(`${errors.length} error(s) across ${scripts.length} scripts`);
  process.exit(1);
}
console.log(`ok — ${scripts.length} scripts follow the CLI conventions`);
