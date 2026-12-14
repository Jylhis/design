import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { equal, root, test } from "./harness.mjs";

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
    for (const m of src.matchAll(/^export function (\w+)/gm)) {
      if (!new RegExp(`export declare function ${m[1]}\\b`).test(types)) missing.push(m[1]);
    }
  }
  equal(missing.join(","), "", "exported but not declared");
});
