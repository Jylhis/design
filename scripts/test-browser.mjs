// test-browser.mjs: layout, focus and forced-colour tests of the components in headless Chrome.
// happy-dom (test-components.mjs) computes no layout, no top layer and no real focus order, so
// whatever depends on them is tested here. The sheet, the components and React are the
// working tree's; the page loads nothing from the network.
// Usage: bun scripts/test-browser.mjs [<filter>] [-h | --help] [--version]
//   <filter>   run only tests whose name contains this text
//   CHROME     the browser to run (default: the first Chrome or Chromium on PATH)
// Without a browser it says SKIPPED on stderr and exits 0, so `just test` works on a machine
// that has none. A CHROME that does not exist is an error.
import { root, version } from "./lib/source.mjs";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { findChrome, launch } from "./browser-tests/chrome.mjs";

const args = process.argv.slice(2);
const USAGE = "Usage: bun scripts/test-browser.mjs [<filter>] [-h | --help] [--version]";
if (args.includes("--help") || args.includes("-h")) {
  console.log(
    "test-browser.mjs: layout and focus tests of the components in headless Chrome.\n" +
      `${USAGE}\nSet CHROME to choose the browser.`,
  );
  process.exit(0);
}
if (args.includes("--version")) {
  console.log(version());
  process.exit(0);
}
const unknown = args.find((a) => a.startsWith("-"));
if (unknown || args.length > 1) {
  console.error(`test-browser: unexpected argument ${unknown ?? args[1]}\n${USAGE}`);
  process.exit(2);
}
const filter = args[0] ?? "";

let chrome;
try {
  chrome = findChrome();
} catch (e) {
  console.error(`test-browser: ${e.message}`);
  process.exit(1);
}
if (!chrome) {
  console.error("test-browser: SKIPPED, no Chrome or Chromium on PATH; set CHROME to run it");
  process.exit(0);
}

// React in development mode, so a bad key, prop or nesting is a console error and fails the test.
const RUNTIME = `
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
globalThis.React = React;
globalThis.mount = (view, args) => {
  const root = createRoot(document.getElementById("app"));
  const View = () => view(React.createElement, globalThis.Jylhis, React, ...args);
  flushSync(() => root.render(React.createElement(View)));
  globalThis.unmount = () => flushSync(() => root.unmount());
};
`;

const dir = mkdtempSync(join(tmpdir(), "ds-browser-"));
let browser;
let failed = 0;
let ran = 0;
try {
  const make = Bun.spawnSync([
    process.execPath, join(root, "scripts/make-bundle.mjs"), "--out", join(dir, "ds.js"),
  ]);
  if (!make.success) throw new Error(`make-bundle: ${make.stderr}`);
  const built = await Bun.build({
    entrypoints: [join(root, "runtime.entry.js")],
    files: { [join(root, "runtime.entry.js")]: RUNTIME },
    target: "browser",
    format: "iife",
    define: { "process.env.NODE_ENV": '"development"' },
  });
  if (!built.success) throw new Error(built.logs.map(String).join("\n"));
  writeFileSync(join(dir, "react.js"), await built.outputs[0].text());
  writeFileSync(
    join(dir, "page.html"),
    `<!doctype html><html lang="en" data-mode="light"><meta charset="utf-8"><title>test</title>
<link rel="stylesheet" href="${pathToFileURL(join(root, "styles.css"))}">
<body><main id="app"></main><script src="react.js"></script><script src="ds.js"></script></body></html>`,
  );
  const url = String(pathToFileURL(join(dir, "page.html")));

  const { tests } = await import("./browser-tests/harness.mjs");
  const at = join(root, "scripts/browser-tests");
  for (const f of readdirSync(at).sort())
    if (f.endsWith(".browser.mjs")) await import(pathToFileURL(join(at, f)).href);

  browser = await launch(chrome, dir);
  for (const { name, opts, fn } of tests) {
    if (!name.includes(filter)) continue;
    ran++;
    const page = await browser.open(url, opts);
    try {
      await fn(page);
      if (page.errors.length) throw new Error(`console error: ${page.errors[0]}`);
      console.log(`ok    ${name}`);
    } catch (e) {
      failed++;
      console.error(`FAIL  ${name}\n      ${String(e?.message ?? e).split("\n").join("\n      ")}`);
    } finally {
      await page.close();
    }
  }
} catch (e) {
  failed++;
  console.error(`test-browser: ${e?.stack ?? e}`);
} finally {
  if (browser) await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
if (!failed && !ran) {
  console.error(`test-browser: no test matches "${filter}"`);
  process.exit(1);
}
if (failed) {
  console.error(`${failed} of ${ran} browser tests failed`);
  process.exit(1);
}
console.log(`ok: ${ran} browser tests in ${chrome}`);
