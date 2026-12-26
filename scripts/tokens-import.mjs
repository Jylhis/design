// tokens-import.mjs — take token edits made in the Design System artifact back
// into the DTCG sources. Platform templates name roles, so they follow.
// Usage: bun scripts/tokens-import.mjs <artifact tokens.json> [--dry-run]
//   <artifact tokens.json>  the artifact's project/tokens.json (list-shaped).
//   --dry-run               report the changes, write nothing.
// Theme ids are light,dark or paper,amber, optionally followed by their contrast ids.
// Names may or may not carry "color-".
// Imports seeds only: colours (colour roles, syntax, status, chart, ANSI slots and the
// overlay inks), spacing, radius (radius, radius-none), borderWidth, layout,
// the control box (control-h, touch-min) and halftone field, breakpoint, focus ring, zIndex,
// shadow-float, type.families and type.style. A name whose DTCG target does not exist is
// reported as unknown: structure changes are code changes, so roles are
// never created. Derived tokens (foregrounds, code-*, syntax-tag, scrim) and
// aliased values are compared with the repo and reported, never written.
// Run the generator and the validators after.
const { readFileSync, writeFileSync } = globalThis.process.getBuiltinModule("node:fs");
const { join } = globalThis.process.getBuiltinModule("node:path");
import { cli } from "./lib/cli.mjs";
import { load, root } from "./lib/source.mjs";
import { MODES, baseMode } from "./lib/tokens.mjs";
import { aliasChain, aliasPath, mergeDocs, resolveValue } from "./lib/resolve.mjs";
import { oklabFromHex, primitiveName } from "./lib/color.mjs";
import { NEAR, RAMP_NEAR } from "./lib/palette-checks.mjs";
import { cssVars } from "./lib/artifact.mjs";
import {
  THEME_ID_SETS,
  colorTarget,
  colorValue,
  parseColor,
  parseDim,
  parseShadow,
  parseStack,
  sameDim,
  shadowKey,
  showDim,
} from "./lib/artifact-import.mjs";

const {
  "dry-run": dry,
  operands: [input],
} = cli({
  script: "tokens-import.mjs",
  summary: "apply Design System artifact token edits to tokens/*.tokens.json.",
  usage: "<artifact tokens.json> [--dry-run]",
  options: { "--dry-run": "flag" },
  operands: [1, 1],
  details: "Example: bun scripts/tokens-import.mjs ~/Downloads/tokens.json --dry-run",
});
const fail = (msg) => {
  console.error(`tokens-import.mjs: ${msg}`);
  process.exit(1);
};

const file = (m) => join(root, "tokens", `${m}.tokens.json`);
const original = Object.fromEntries(["base", ...MODES].map((m) => [m, readFileSync(file(m), "utf8")]));
const src = Object.fromEntries(Object.entries(original).map(([m, text]) => [m, JSON.parse(text)]));
const repo = (() => {
  const { core, theme } = load();
  return cssVars(core, theme);
})();

const changes = [];
const unknown = [];
const derived = [];
const at = (doc, path) => path.reduce((node, key) => node?.[key], doc);
const tokenAt = (doc, path) => {
  const node = at(doc, path);
  return node && "$value" in node ? node : undefined;
};
// The literal colour a token holds in a mode, following aliases.
const merged = new Map();
const modeDoc = (mode) => {
  if (!mode.endsWith("-contrast")) return src[mode];
  if (!merged.has(mode)) merged.set(mode, mergeDocs(src[baseMode(mode)], src[mode]));
  return merged.get(mode);
};
const modeToken = (mode, path) => tokenAt(modeDoc(mode), path);
const colorOf = (mode, value) => resolveValue(value, [modeDoc(mode), src.base]);
const showColor = ({ hex, alpha }) => (alpha === undefined ? hex : `${hex}/${alpha}`);
// A role holds no colour of its own: it aliases a primitive (the `palette` group) or, by
// meaning, another role. An incoming colour that differs from a role's value in a context is
// applied by the role's chain:
//   a role that follows another    reported, nothing written: change the role it follows;
//   a colour a primitive holds     the role is rebound to that primitive;
//   any other colour               the role gets a primitive named by the naming rule, and a
//                                  primitive no role ends at any more is dropped.
// A new primitive that would be a near twin of the shared one it leaves, or whose name another
// colour holds, is reported instead: those need a decision by hand.
// The order is the repo's, not the artifact's: base modes before the contrast layers that
// inherit from them, a role before the roles that follow it, then by name.
const pending = [];
const refused = [];
const setColor = (path, mode, next) => pending.push({ path, mode, next });
const PRIMITIVE = "palette.";
const ROLE_GROUPS = ["color", "syntax", "status", "chart", "ansi"];
const chainOf = (mode, path) =>
  aliasChain(modeToken(mode, path).$value, [modeDoc(mode), src.base]).hops;
const rolesOf = (mode) =>
  ROLE_GROUPS.flatMap((g) =>
    Object.entries(modeDoc(mode)[g] ?? {})
      .filter(([k, v]) => !k.startsWith("$") && v?.$value !== undefined)
      .map(([k]) => [g, k]),
  );
// The visible primitives of a context as name → colour.
const primitives = (mode) =>
  Object.entries(modeDoc(mode).palette ?? {}).filter(([k, v]) => !k.startsWith("$") && v.$value);
// The roles that alias primitive `name` themselves, per context that sees it. A role that
// reaches it through another role follows that role and is not listed.
const holders = (mode, name) =>
  MODES.filter((m) => baseMode(m) === baseMode(mode) && modeDoc(m).palette?.[name]).flatMap((m) =>
    rolesOf(m)
      .filter((p) => chainOf(m, p)[0] === `${PRIMITIVE}${name}`)
      .map((p) => ({ mode: m, path: p })),
  );
const sameHex = (a, b) => a.hex.toLowerCase() === b.hex.toLowerCase();
const setToken = (mode, path, patch) => {
  const group = path.slice(0, -1).reduce((doc, key) => (doc[key] ??= {}), src[mode]);
  // A contrast file is a sparse override: keep what it already states (claims and a description
  // too, when it states no value), never the inherited metadata that modeDoc merged in.
  group[path.at(-1)] = { ...patch, ...at(src[mode], path), ...patch };
  merged.clear();
};
const dropUnheld = (mode) => {
  for (const file of [baseMode(mode), `${baseMode(mode)}-contrast`])
    for (const [name] of Object.entries(src[file].palette ?? {})) {
      if (name.startsWith("$") || holders(file, name).length) continue;
      delete src[file].palette[name];
      merged.clear();
      changes.push(`palette.${name} (${file}): dropped, no role holds it`);
    }
};
const near = (a, b, ramp) => {
  const [x, y] = [oklabFromHex(a), oklabFromHex(b)];
  return Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b) < (ramp ? RAMP_NEAR : NEAR);
};
const roleColor = (mode, path) => colorOf(mode, modeToken(mode, path).$value);
const roleKey = (mode, path) => `${path.join(".")} (${mode})`;
const written = new Set();
const applyColor = ({ path, mode, next }) => {
  const node = modeToken(mode, path);
  const was = roleColor(mode, path);
  if (was.hex === next.hex && (was.alpha ?? 1) === (next.alpha ?? 1)) return;
  const label = roleKey(mode, path);
  const move = `${showColor(was)} → ${showColor(next)}`;
  const hops = chainOf(mode, path);
  if (!hops.length) {
    changes.push(`${label}: ${move}`);
    written.add(label);
    return setToken(mode, path, { $value: colorValue(next) });
  }
  if (!hops[0].startsWith(PRIMITIVE)) {
    // The artifact states every role, so a follower the person did not touch still holds the
    // colour its target had: it moves along.
    if (sameHex(next, before.get(label))) return;
    return refused.push(`${label}: ${move}; it follows {${hops[0]}}, change that role`);
  }
  const bind = (name) => {
    changes.push(`${label}: ${move}, now palette.${name}`);
    written.add(label);
    setToken(mode, path, { $value: `{${PRIMITIVE}${name}}` });
  };
  const held = primitives(mode).find(([, v]) => sameHex(v.$value, next));
  if (held) return bind(held[0]);
  const old = hops[0].slice(PRIMITIVE.length);
  const own = path.join(".");
  // Another role on the old primitive, or this role in a context that states another colour,
  // keeps the old primitive in use.
  const stays = holders(mode, old).filter((h) => {
    if (h.path.join(".") !== own) return true;
    const wants = pending.find((c) => c.mode === h.mode && c.path.join(".") === own);
    return h.mode !== mode && wants !== undefined && !sameHex(wants.next, next);
  });
  const source = modeDoc(mode).palette[old];
  const ramp = source.$extensions?.["com.jylhis"]?.ramp;
  if (stays.some((h) => h.mode === mode) && near(source.$value.hex, next.hex, ramp))
    return refused.push(
      `${label}: ${move}; too close to palette.${old}, which ${stays.length} other ` +
        "roles hold: change the primitive by hand",
    );
  const name = primitiveName(next.hex);
  const taken = modeDoc(mode).palette[name];
  // A contrast layer may not redefine a primitive of its base mode (validate-tokens), and
  // changing it there would change the base mode too.
  if (taken && (name !== old || stays.length || !src[mode].palette?.[old]))
    return refused.push(
      `${label}: ${move}; the name palette.${name} belongs to ${taken.$value.hex}: change it by hand`,
    );
  const meta = ramp ? { $extensions: { "com.jylhis": { ramp } } } : {};
  setToken(mode, ["palette", name], { $value: colorValue(next), ...meta });
  bind(name);
};
const before = new Map(
  MODES.flatMap((m) =>
    rolesOf(m).map((p) => [roleKey(m, p), roleColor(m, p)]),
  ),
);

const art = JSON.parse(readFileSync(input, "utf8"));
const ids = (art.color?.themes ?? []).map((t) => t.id);
const idSet = THEME_ID_SETS.find((s) => s.join() === ids.join());
if (!idSet) {
  const want = THEME_ID_SETS.map((s) => s.join(", ")).join(" or ");
  fail(`expected themes ${want}, got ${ids.join(", ")}`);
}
const modes = MODES.slice(0, idSet.length);
const idOf = Object.fromEntries(modes.map((m, i) => [m, idSet[i]]));
// A mode the artifact does not state is undefined: the repo keeps its value, whatever the other
// modes hold.
const pick = (value, mode) => (typeof value === "object" ? value[idOf[mode]] : value);

// A value as the artifact holds it in a mode; {name} follows the artifact's own tokens.
const byName = new Map((art.color?.tokens ?? []).map((t) => [t.name.replace(/^color-/, ""), t]));
const artValue = (token, mode, depth = 0) => {
  const raw = pick(token.value, mode);
  if (raw === undefined) return { raw, alias: false };
  const ref = aliasPath(raw);
  if (!ref) return { raw, alias: false };
  const next = byName.get(ref.replace(/^color-/, ""));
  if (!next || depth > 8) fail(`${token.name}: alias {${ref}} has no target in the artifact`);
  return { raw: artValue(next, mode, depth + 1).raw, alias: true };
};
const norm = (s) => String(s).toLowerCase().replace(/\s+/g, "");
const sameColor = (a, b) => {
  const [x, y] = [parseColor(a, true), parseColor(b, true)];
  return x && y ? x.hex === y.hex && (x.alpha ?? 1) === (y.alpha ?? 1) : norm(a) === norm(b);
};

const has = (path) => at(src.light, path) !== undefined;
for (const t of art.color?.tokens ?? []) {
  const target = colorTarget(t.name, has);
  const cssName = `color-${t.name.replace(/^color-/, "")}`;
  if (target.derived && !repo.light.has(cssName)) target.unknown = true;
  if (target.unknown) {
    unknown.push(t.name);
    continue;
  }
  for (const m of modes) {
    const { raw, alias } = artValue(t, m);
    if (raw === undefined) continue;
    if (target.derived || alias) {
      const mine = target.path
        ? showColor(colorOf(m, modeToken(m, target.path).$value))
        : repo[m].get(cssName);
      if (!sameColor(raw, mine)) derived.push(`${t.name} (${m}): artifact ${raw}, repo ${mine}`);
      continue;
    }
    const color = parseColor(raw, target.overlay);
    if (!color) {
      const forms = target.overlay ? "hex or rgba()" : "6-digit hex or #rgb";
      fail(`${t.name} (${m}) is not a ${forms}: ${raw}`);
    }
    setColor(target.path, m, color);
  }
}
const rank = ({ mode, path }) => [MODES.indexOf(mode), chainOf(mode, path).length, path.join(".")];
const order = pending
  .map((c) => [rank(c), c])
  .sort(([a], [b]) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : 1));
for (const [, c] of order) applyColor(c);
if (written.size) for (const m of modes.filter((m) => baseMode(m) === m)) dropUnheld(m);
const along = MODES.flatMap((m) =>
  rolesOf(m).filter((p) => {
    const key = roleKey(m, p);
    return !written.has(key) && !sameHex(roleColor(m, p), before.get(key));
  }).map((p) => `${roleKey(m, p)}: ${showColor(before.get(roleKey(m, p)))} → ${showColor(roleColor(m, p))}`),
);

// Dimension families: artifact section → [source group, name prefix].
const DIMS = {
  spacing: ["space", "space-"],
  radius: ["radius", "radius-"],
  borderWidth: ["border", "border-"],
  layout: ["layout", "layout-"],
  breakpoint: ["breakpoint", "breakpoint-"],
  focus: ["focus", "focus-ring-"],
  part: ["part", "part-"],
};
const importDim = (path, name, text) => {
  const node = tokenAt(src.base, path);
  const next = parseDim(text);
  if (!node || !next) return unknown.push(name);
  const label = path.join(".");
  const was = resolveValue(node.$value, [src.base]);
  if (sameDim(was, next)) return;
  if (aliasPath(node.$value)) return derived.push(`${label}: artifact ${text}, repo ${showDim(was)}`);
  changes.push(`${label}: ${showDim(was)} → ${text}`);
  node.$value = next;
};
// Artifact names the repo files elsewhere: the one corner, the control box (the
// default density tier and the coarse-pointer floor) and the halftone field.
const NAMED = {
  radius: ["radius", "default"],
  "radius-none": ["radius", "none"],
  "control-h": ["density", "default", "control-h"],
  "touch-min": ["density", "coarse-pointer-floor"],
  "halftone-pitch": ["texture", "halftone-pitch"],
  "halftone-dot-radius": ["texture", "halftone-dot-radius"],
};
for (const [family, [group, prefix]] of Object.entries(DIMS))
  for (const t of art[family]?.tokens ?? []) {
    const key = t.name.startsWith(prefix) ? t.name.slice(prefix.length) : t.name;
    importDim(NAMED[t.name] ?? [group, key], t.name, t.value);
  }

for (const t of art.zIndex?.tokens ?? []) {
  const node = tokenAt(src.base, ["z", t.name.replace(/^z-/, "")]);
  const next = Number(t.value);
  if (!node || !Number.isInteger(next)) unknown.push(t.name);
  else if (node.$value !== next) {
    changes.push(`z.${t.name.slice(2)}: ${node.$value} → ${next}`);
    node.$value = next;
  }
}

// The float shadow is the one shadow of the system.
for (const t of art.shadow?.tokens ?? []) {
  if (t.name !== "shadow-float") {
    unknown.push(t.name);
    continue;
  }
  for (const m of modes) {
    const text = pick(t.value, m);
    if (text === undefined) continue;
    const layers = parseShadow(text);
    const current = modeToken(m, ["shadow", "float"]).$value;
    if (!layers) fail(`${t.name} (${m}) is not a list of "x y blur [spread] color" layers: ${text}`);
    if (shadowKey(current) === shadowKey(layers)) continue;
    changes.push(`shadow.float (${m}): ${repo[m].get("shadow-float")} → ${text}`);
    setToken(m, ["shadow", "float"], { $value: layers });
  }
}

// type.families.<name> is a font stack.
for (const [name, text] of Object.entries(art.type?.families ?? {})) {
  const node = tokenAt(src.base, ["font", name]);
  const next = parseStack(text);
  if (!node) {
    unknown.push(`type.families.${name}`);
    continue;
  }
  if (!next) fail(`type.families.${name} is not a list of font names: ${text}`);
  const was = resolveValue(node.$value, [src.base]);
  if (was.join() === next.join()) continue;
  const move = `font.${name}: ${was.join(", ")} → ${next.join(", ")}`;
  if (aliasPath(node.$value)) {
    if (next.join() !== resolveValue(node.$value, [JSON.parse(original.base)]).join())
      refused.push(`${move}; it follows ${node.$value}`);
    continue;
  }
  changes.push(move);
  node.$value = next;
}

// type.style.<name> is a typography token; the group exists once the sources define it.
// Only the keys the artifact states: an absent key leaves the repo's value alone.
const styleParts = (s) => ({
  ...(s.fontSize === undefined ? {} : { fontSize: parseDim(s.fontSize) }),
  ...(s.lineHeight === undefined ? {} : { lineHeight: s.lineHeight }),
  ...(s.fontWeight === undefined ? {} : { fontWeight: s.fontWeight }),
  ...(s.letterSpacing === undefined ? {} : { letterSpacing: parseDim(s.letterSpacing) }),
});
// A number goes into the generated CSS as it stands, so anything else stops the import.
const checkNumbers = (s) => {
  if (s.lineHeight !== undefined && !(Number.isFinite(s.lineHeight) && s.lineHeight > 0))
    fail(`type.style.${s.name}: lineHeight is not a positive number: ${s.lineHeight}`);
  if (s.fontWeight !== undefined &&
      !(Number.isInteger(s.fontWeight) && s.fontWeight >= 100 && s.fontWeight <= 900))
    fail(`type.style.${s.name}: fontWeight is not an integer from 100 to 900: ${s.fontWeight}`);
};
const zero = { value: 0, unit: "px" };
const showStyle = (v, ls) => `${showDim(v.fontSize)}/${v.lineHeight}/${v.fontWeight}${ls}`;
for (const g of art.type?.groups ?? [])
  for (const s of g.styles ?? []) {
    const node = tokenAt(src.base, ["type", "style", s.name]);
    checkNumbers(s);
    const next = styleParts(s);
    // An unparsable size or tracking is reported, never written as null.
    if (!node || next.fontSize === null || next.letterSpacing === null) {
      unknown.push(`type.style.${s.name}`);
      continue;
    }
    const family = s.family ?? g.family;
    if (family !== undefined && node.$value.fontFamily !== `{font.${family}}`)
      refused.push(
        `type.style.${s.name}: family ${node.$value.fontFamily} → {font.${family}}; change it by hand`,
      );
    const was = node.$value;
    const wasLs = was.letterSpacing ?? zero;
    const same =
      (next.fontSize === undefined || sameDim(was.fontSize, next.fontSize)) &&
      (next.lineHeight === undefined || was.lineHeight === next.lineHeight) &&
      (next.fontWeight === undefined || was.fontWeight === next.fontWeight) &&
      (next.letterSpacing === undefined || sameDim(wasLs, next.letterSpacing));
    if (same) continue;
    const ls = (d) => (d ? `/${showDim(d)}` : "");
    const now = { ...was, ...next };
    changes.push(
      `type.style.${s.name}: ${showStyle(was, ls(was.letterSpacing))} → ${showStyle(now, ls(now.letterSpacing))}`,
    );
    node.$value = { ...was, ...next };
  }

// A section this script does not write is compared with the repo, so an edit there is not lost
// without a word.
const HANDLED = new Set([...Object.keys(DIMS), "color", "type", "shadow", "zIndex"]);
for (const [family, section] of Object.entries(art))
  if (!HANDLED.has(family))
    for (const t of Array.isArray(section?.tokens) ? section.tokens : []) {
      const mine = repo.light.get(t.name);
      if (mine === undefined) unknown.push(t.name);
      else if (norm(mine) !== norm(pick(t.value, "light")))
        derived.push(`${t.name}: artifact ${pick(t.value, "light")}, repo ${mine}`);
    }

for (const c of changes) console.log(c);
for (const a of along) console.log(`moves along: ${a}`);
for (const d of derived) console.log(`derived, not written: ${d}`);
for (const r of refused) console.log(`not written: ${r}`);
if (unknown.length) console.log(`unknown, not imported: ${unknown.join(", ")}`);
if (!changes.length) {
  console.log("no changes");
  process.exit(0);
}
if (dry) process.exit(0);

for (const m of ["base", ...MODES]) {
  const text = JSON.stringify(src[m], null, 2) + "\n";
  if (text !== original[m]) writeFileSync(file(m), text);
}

console.log("next: just generate && just validate");
