import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { component, equal, h, render, root, test } from "./harness.mjs";

const EXPORTED = /^export (?:function|const \w+ = React\.forwardRef\(function) (\w+)/gm;

test("every function a component file exports is declared in its .d.ts", () => {
  const missing = [];
  const dir = join(root, "components");
  for (const name of readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    let src;
    let types;
    try {
      src = readFileSync(join(dir, name.name, `${name.name}.jsx`), "utf8");
      types = readFileSync(join(dir, name.name, `${name.name}.d.ts`), "utf8");
    } catch {
      continue;
    }
    for (const m of src.matchAll(EXPORTED)) {
      if (!new RegExp(`export declare function ${m[1]}\\b`).test(types)) missing.push(m[1]);
    }
  }
  equal(missing.join(","), "", "exported but not declared");
});

test("every function a component file exports is named in design-components.7", () => {
  const page = readFileSync(join(root, "design-components.7"), "utf8");
  const missing = [];
  for (const name of readdirSync(join(root, "components"))) {
    let src;
    try {
      src = readFileSync(join(root, "components", name, `${name}.jsx`), "utf8");
    } catch {
      continue;
    }
    for (const m of src.matchAll(EXPORTED))
      if (!new RegExp(`\\b${m[1]}\\b`).test(page)) missing.push(m[1]);
  }
  equal(missing.join(","), "", "exported but not in the manual page");
});

test("a component whose types take a ref forwards it, also on React 18", async () => {
  // React 18 passes a ref only through forwardRef; the tests run on a later React.
  const props = { title: "t", label: "l", open: false, onClose() {} };
  for (const [name, tag] of [
    ["Checkbox", "INPUT"],
    ["Drawer", "DIALOG"],
    ["IndexPanel", "DIALOG"],
    ["Modal", "DIALOG"],
  ]) {
    const types = readFileSync(join(root, "components", name, `${name}.d.ts`), "utf8");
    equal(/^ {2}ref\?: React\.Ref</m.test(types), true, `${name} declares ref`);
    const C = (await component(name))[name];
    equal(C.$$typeof, Symbol.for("react.forward_ref"), `${name} uses forwardRef`);
    const ref = React.createRef();
    await render(h(C, { ...props, ref }));
    equal(ref.current?.tagName, tag, `${name} fills the ref`);
  }
});
