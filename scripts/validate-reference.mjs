// validate-reference.mjs — the generated blocks of the manual pages match the tokens and icons.
// Usage: bun scripts/validate-reference.mjs [-h | --help] [--version]
import { cli } from "./lib/cli.mjs";
import { at, load } from "./lib/source.mjs";
import { planPages } from "./lib/reference.mjs";

cli({
  script: "validate-reference.mjs",
  summary: "fail when a generated block of a manual page is stale.",
});

const { plans, problems } = planPages(at(), load());
for (const { page, current, next } of plans)
  if (current !== next) problems.push(`${page}: a generated block is stale; run just generate`);

if (problems.length) {
  console.error(problems.map((p) => `ERROR: ${p}`).join("\n"));
  process.exit(1);
}
console.log(`generated blocks current (${plans.length} pages)`);
