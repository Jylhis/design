// Icons sized by CSS keep at least a 1.5px stroke and the 1.75/24 ratio above 21px: the shapes
// draw a non-scaling stroke of max(1.5px, size * 1.75em / 24), because vector-effect is not
// inherited. Every stroke selector must match a rule of the stylesheet that sizes that icon.
import { assert, css, test } from "./harness.mjs";

const components = css("components/components.css").replace(/\/\*[\s\S]*?\*\//g, "");
const blocks = [...components.matchAll(/(?:^|\n)([^{}\n][^{}]*)\{([^}]*)\}/g)].map((m) => ({
  sel: m[1].trim(),
  body: m[2],
}));
const size = (body) => /(?:^|\s)inline-size:\s*(1em|var\(--part-icon\));/.exec(body)?.[1];
const sizing = new Map(
  blocks
    .filter((b) => size(b.body) && /ds-(icon|link__icon|mark__chevron)\b/.test(b.sel))
    .flatMap((b) => b.sel.split(",").map((x) => [x.trim(), size(b.body)])),
);
// .ds-icon--sized takes its size from the component, not from a rule of the stylesheet.
const strokeRules = blocks.filter(
  (b) => b.body.includes("vector-effect: non-scaling-stroke") && b.sel !== ".ds-icon--sized > *",
);

test("CSS: icons sized by CSS draw a non-scaling stroke in the ratio of their size, 1.5px at least", () => {
  assert(strokeRules.length, "no non-scaling-stroke rule for CSS-sized icons");
  const covered = new Set();
  for (const r of strokeRules) {
    for (const sel of r.sel.split(",").map((x) => x.trim())) {
      assert(sel.endsWith(":not([style]) > *"), `${sel} must target the shapes of an unsized icon`);
      const root = sel.replace(/:not\(\[style\]\) > \*$/, "");
      assert(sizing.has(root), `${root} has no rule in the stylesheet that sizes the icon`);
      const want = `max(var(--part-icon-stroke-min), ${sizing.get(root)} * var(--part-icon-stroke))`;
      assert(r.body.includes(`stroke-width: ${want};`), `${sel}: stroke-width is not ${want}`);
      covered.add(root);
    }
  }
  for (const root of sizing.keys()) assert(covered.has(root), `${root} sizes an icon but has no stroke rule`);
});
