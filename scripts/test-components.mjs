// test-components.mjs: behaviour tests of components/*/*.jsx in a DOM.
// React and happy-dom come from node_modules (devDependencies; `just test-deps`), so a
// missing install fails early in the justfile instead of fetching during the test.
// `bun test` does not auto-install, so this script is its own small runner.
// Usage: bun scripts/test-components.mjs [<filter>] [-h | --help] [--version]
//   <filter>   run only tests whose name contains this text
import { cli } from "./lib/cli.mjs";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [filter = ""] = cli({
  script: "test-components.mjs",
  summary: "component behaviour tests in happy-dom.",
  usage: "[<filter>]",
  operands: [0, 1],
}).operands;

const here = dirname(fileURLToPath(import.meta.url));
const { GlobalRegistrator } = await import("@happy-dom/global-registrator");
GlobalRegistrator.register({ url: "http://localhost/", width: 1024, height: 768 });
// React binds reportError when it loads; route it to the running test.
globalThis.reportError = (e) => (globalThis.dsReportError ?? console.error)(e);
const React = (await import("react")).default;
globalThis.React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Components read React off the global (as in the bundle); their JSX imports
// resolve to this one React, never a second auto-installed copy.
Bun.plugin({
  name: "react-global",
  setup(build) {
    const components = join(here, "..", "components");
    build.onResolve({ filter: /^react(\/jsx-(dev-)?runtime)?$/ }, (a) =>
      a.importer.startsWith(components) ? { path: a.path, namespace: "react-global" } : undefined,
    );
    build.onLoad({ filter: /.*/, namespace: "react-global" }, () => ({
      loader: "js",
      contents: `const R = globalThis.React;
const el = (t, p, k) => R.createElement(t, k === undefined ? p : { ...p, key: k });
const els = (t, { children, ...p }, k) =>
  R.createElement(t, k === undefined ? p : { ...p, key: k }, ...children);
export const jsx = el, jsxs = els, jsxDEV = (t, p, k, many) => (many ? els : el)(t, p, k);
export const Fragment = R.Fragment;
export default R;`,
    }));
  },
});

const { tests } = await import("./component-tests/harness.mjs");
const dir = join(here, "component-tests");
for (const f of readdirSync(dir).sort()) {
  if (f.endsWith(".dom.mjs")) await import(pathToFileURL(join(dir, f)).href);
}

let failed = 0;
let ran = 0;
for (const { name, fn } of tests) {
  if (!name.includes(filter)) continue;
  ran++;
  try {
    await fn();
    console.log(`ok    ${name}`);
  } catch (e) {
    failed++;
    console.error(`FAIL  ${name}\n      ${String(e?.stack ?? e).split("\n").join("\n      ")}`);
  }
}
await GlobalRegistrator.unregister();
if (!ran) {
  console.error(`test-components: no test matches "${filter}"`);
  process.exit(1);
}
if (failed) {
  console.error(`${failed} of ${ran} component tests failed`);
  process.exit(1);
}
console.log(`ok: ${ran} component tests`);
