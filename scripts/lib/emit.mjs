import { MODES } from "./tokens.mjs";
// emit.mjs — pure generation logic for the Jylhis theming framework.
// No IO, no node deps: usable from bun (scripts/generate.mjs) and the browser.
// Inputs: the { core, theme } model from tokens.mjs.

export const hexToRgb = (h) => {
  const s = h.replace("#", "");
  const v =
    s.length === 3
      ? s
          .split("")
          .map((c) => c + c)
          .join("")
      : s;
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
};
const chan = (c) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
};
export const luminance = (h) => {
  const [r, g, b] = hexToRgb(h);
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
};
export const contrast = (a, b) => {
  const l1 = luminance(a),
    l2 = luminance(b);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
};
export const round2 = (n) => Math.round(n * 100) / 100;
// fg at alpha a flattened over bg, as color-mix(in srgb, fg a, transparent) renders.
export const mixHex = (fg, bg, a) => {
  const [x, y] = [hexToRgb(fg), hexToRgb(bg)];
  const ch = (c, i) => Math.round(c * a + y[i] * (1 - a)).toString(16).padStart(2, "0");
  return "#" + x.map(ch).join("");
};
// A contrast claim measured as stated: fg on its ground, or on a tint of fg over
// that ground when the claim names one (the Alert body: status at 10%).
export const claimContrast = (c, roles, palette) => {
  const fg = roles[c.fg][c.mode];
  const ground = palette[c.bg][c.mode];
  return contrast(fg, c.tint ? mixHex(fg, ground, c.tint) : ground);
};

// Every colour role of a theme as { role: { light, dark } }, palette+syntax+status flattened.
export const roleMap = (t) => {
  const out = {};
  for (const section of ["palette", "syntax", "status", "chart"])
    for (const [k, v] of Object.entries(t[section] || {})) out[k] = v;
  return out;
};

const rgba = (hex, a) => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

// ── tokens.css ──────────────────────────────────────────────────────────────
const colorBlock = (t, mode) => {
  const p = t.palette,
    s = t.syntax,
    st = t.status,
    L = [];
  const v = (r) => p[r][mode];
  L.push(
    "  /* Background */",
    `  --color-bg: ${v("bg")};`,
    `  --color-bg-subtle: ${v("bg-subtle")};`,
  );
  L.push(
    "  /* Surface */",
    `  --color-surface: ${v("surface")};`,
    `  --color-surface-raised: ${v("surface-raised")};`,
  );
  L.push(
    "  /* Text */",
    `  --color-text: ${v("text")};`,
    `  --color-text-muted: ${v("text-muted")};`,
    `  --color-text-heading: ${v("text-heading")};`,
    `  --color-text-faint: ${v("text-faint")};`,
    "  /* Frame: field names, table heads, keys (ochre by day, amber by night) */",
    `  --color-label: ${v("label")};`,
  );
  L.push(
    "  /* Primary: the one signal per page (SBB red by day, amber by night) */",
    `  --color-primary: ${v("primary")};`,
    `  --color-primary-hi: ${v("primary-hi")};`,
    `  --color-primary-lo: ${v("primary-lo")};`,
    `  --color-primary-edge: ${v("primary-edge")};`,
    "  /* Links and focus */",
    `  --color-link: ${v("link")};`,
    `  --color-link-underline-hover: ${v("link-underline-hover")};`,
    `  --color-focus-ring: ${v("focus-ring")};`,
    `  --color-selection-bg: ${v("selection-bg")};`,
    `  --color-cursor: ${v("cursor")};`,
    // Per mode block, not only :root: a custom property resolves its var() where
    // it is declared, so a :root ring would keep the page ring in a scoped panel.
    "  --focus-ring: var(--focus-ring-width) solid var(--color-focus-ring);",
  );
  if (p["destructive"]) L.push(`  --color-destructive: ${v("destructive")};`);
  if (p["destructive-face"]) L.push(`  --color-destructive-face: ${v("destructive-face")};`);
  L.push(
    "  /* Borders */",
    `  --color-border: ${v("border")};`,
    `  --color-border-strong: ${v("border-strong")};`,
    `  --color-rule: ${v("rule")};`,
    "  /* Bevel: pressable controls only */",
    `  --color-bevel-face: ${v("bevel-face")};`,
    `  --color-bevel-hi: ${v("bevel-hi")};`,
    `  --color-bevel-lo: ${v("bevel-lo")};`,
    `  --color-bevel-edge: ${v("bevel-edge")};`,
  );
  L.push(
    "  /* Code */",
    `  --color-code-bg: ${v("bg-subtle")};`,
    `  --color-code-text: ${v("text")};`,
    `  --color-code-border: ${v("border")};`,
  );
  L.push("  /* Syntax */");
  for (const [k, e] of Object.entries(s))
    L.push(`  --color-${k.replace("syn-", "syntax-")}: ${e[mode]};`);
  L.push(`  --color-syntax-tag: ${s["syn-type"][mode]};`);
  L.push("  /* Syntax emphasis — themes may carry meaning in weight/style instead of hue */");
  for (const [k, e] of Object.entries(s)) {
    const b = k.replace("syn-", "syntax-");
    L.push(`  --${b}-weight: ${e.weight || 400}; /* @kind other */`);
    L.push(`  --${b}-style: ${e.style || "normal"}; /* @kind other */`);
  }
  L.push("  /* Status */");
  for (const [k, e] of Object.entries(st)) L.push(`  --color-${k}: ${e[mode]};`);
  L.push("  /* Chart: the Du Bois palette, inside charts only */");
  for (const [k, e] of Object.entries(t.chart || {})) L.push(`  --color-${k}: ${e[mode]};`);
  if (t.shadowFloat) L.push(`  --shadow-float: ${t.shadowFloat[mode]}; /* @kind shadow */`);
  // Foreground pairs. The accent pairs stay in the tokens for the desktop
  // targets; the web has no accent variables since 7.0.
  for (const [role, pr] of Object.entries(t.pairs || {}))
    if (!role.startsWith("accent")) L.push(`  --color-${role}-foreground: ${p[pr.modeFg?.[mode] ?? pr.fg][mode]};`);
  L.push(`  --color-scrim: ${rgba(v("scrim"), (t.scrimAlpha || {})[mode] ?? 0.45)};`);
  for (const [k, e] of Object.entries(t.overlay || {})) L.push(`  --color-${k}: ${e[mode]};`);
  return L.join("\n");
};

// The radius variables: none and the one default corner.
export const radiusLines = (radii) => [
  "  --radius-none: " + radii.none + ";",
  "  --radius: " + radii.default + ";",
];

// The type styles: size, line height, weight and letter spacing per style plus
// a --type-<name> font shorthand (--font-<name> would collide with the families).
const typeStyleLines = (T) => {
  const L = [];
  for (const [n, s] of Object.entries(T.styles)) {
    const size = s.fluidSize ?? s.fontSize;
    L.push(`  --type-${n}-size: ${size};`);
    L.push(`  --type-${n}-line-height: ${s.lineHeight}; /* @kind other */`);
    L.push(`  --type-${n}-weight: ${s.fontWeight}; /* @kind other */`);
    if (s.letterSpacing) L.push(`  --type-${n}-letter-spacing: ${s.letterSpacing};`);
    const short = `${s.fontWeight} ${size}/${s.lineHeight} var(--font-${s.family})`;
    L.push(`  --type-${n}: ${short}; /* @kind other */`);
  }
  return L;
};

export const emitTokensCss = (core, def) => {
  const T = core.typography,
    out = [];
  out.push(
    "/*",
    " * tokens.css — GENERATED from tokens/*.tokens.json. Do not edit by hand.",
    ' * Modes: data-mode="light|dark" on <html> picks one; with no data-mode the',
    " * page follows the OS (prefers-color-scheme). Print is always light.",
    " */",
    "",
    // Declared first so it is the lowest layer: unlayered rules and any layer
    // a consumer declares later (utility classes) win over the scope rule.
    "@layer ds.base;",
    "",
  );
  out.push(`/* ${def.meta.name} — ${def.meta.modes.light} (default) */`);
  out.push(":root {", "  color-scheme: light;");
  out.push(colorBlock(def, "light"));
  out.push("  /* Spacing */");
  for (const [k, v] of Object.entries(core.spacing)) out.push(`  --space-${k}: ${v};`);
  out.push("  /* Layout */");
  out.push(
    `  --layout-max: ${core.layout.max};`,
    `  --layout-measure: ${core.layout.measure};`,
    `  --layout-rail: ${core.layout.rail};`,
    `  --layout-rail-collapsed: ${core.layout.railCollapsed};`,
    `  --layout-header-height: ${core.layout.headerHeight};`,
    `  --layout-header-height-compact: ${core.layout.headerHeightCompact};`,
    `  --layout-content-max: ${core.layout.contentMax};`,
    `  --layout-margin-width: ${core.layout.marginWidth};`,
    `  --layout-gap: ${core.layout.gap};`,
    `  --layout-padding-mobile: ${core.layout.paddingMobile};`,
  );
  out.push("  /* Radii: one corner */", ...radiusLines(core.radii));
  out.push("  /* Border widths */");
  for (const [k, v] of Object.entries(core.borderWidth))
    if (k !== "notes") out.push(`  --border-${k}: ${v};`);
  out.push("  /* Z-index layers */");
  for (const [k, v] of Object.entries(core.zIndex))
    if (k !== "notes") out.push(`  --z-${k}: ${v}; /* @kind other */`);
  out.push(
    `  /* Breakpoints — reference only; @media rules repeat these literally: sm ${core.breakpoints.sm} · md ${core.breakpoints.md} */`,
  );
  out.push(
    `  --breakpoint-sm: ${core.breakpoints.sm};`,
    `  --breakpoint-md: ${core.breakpoints.md};`,
  );
  out.push("  /* Font families */");
  out.push(`  --font-display: "${T.display.family}", ${T.display.fallback};`);
  out.push(`  --font-body: "${T.body.family}", ${T.body.fallback};`);
  out.push(`  --font-prose: "${T.prose.family}", ${T.prose.fallback};`);
  out.push(`  --font-mono: "${T.mono.family}", ${T.mono.fallback};`);
  if (T.numeric) out.push(`  --font-numeric: "${T.numeric.family}", ${T.numeric.fallback};`);
  out.push("  --font-heading: var(--font-display);");
  out.push("  /* Type styles */", ...typeStyleLines(T));
  out.push("  /* Type scaling floors */");
  out.push(
    `  --type-readable-min: ${T.scaling.readableFloor};`,
    `  --type-floor: ${T.scaling.absoluteFloor};`,
  );
  out.push(
    "  /* Texture: the halftone field */",
    `  --halftone-pitch: ${core.texture.halftonePitch};`,
    `  --halftone-dot-radius: ${core.texture.halftoneDotRadius};`,
  );
  out.push("  /* Density — the default box; density.css owns the full axis */");
  const dd = core.density.default;
  out.push(
    `  --cell-h: ${dd.cellH};`,
    `  --control-h: ${dd.controlH};`,
    `  --touch-min: ${dd.touchMin};`,
  );
  out.push("  /* Focus ring */");
  out.push(
    `  --focus-ring-width: ${core.focus.width};`,
    `  --focus-ring-offset: ${core.focus.offset};`,
  );
  out.push("  /* Transitions */");
  for (const [k, m] of Object.entries(core.motion))
    out.push(`  --transition-${k}: ${m.duration} ${m.css}; /* @kind other */`);
  out.push("}", "");
  out.push(
    "/* Coarse pointers get the touch floor, as in density.css */",
    "@media (pointer: coarse) {",
    "  :root {",
    `    --cell-h: ${core.density.coarsePointerFloor};`,
    `    --control-h: ${core.density.coarsePointerFloor};`,
    `    --touch-min: ${core.density.coarsePointerFloor};`,
    "  }",
    "}",
    "",
  );
  out.push(`/* ${def.meta.name} — ${def.meta.modes.dark} */`);
  const dark = colorBlock(def, "dark");
  const indent = (text) => text.replace(/^/gm, "  ");
  out.push('[data-mode="dark"] {', "  color-scheme: dark;", dark, "}", "");
  // Either mode scopes to any subtree: a light panel inside a dark page.
  out.push(`/* ${def.meta.name} — ${def.meta.modes.light}, scoped */`);
  out.push('[data-mode="light"] {', "  color-scheme: light;", colorBlock(def, "light"), "}", "");
  // `color` inherits as a resolved value, so a scoped subtree would keep the
  // page's ink on the page's ground. :where() keeps it at zero specificity and
  // the ds.base layer puts it under every unlayered or later-layered rule.
  out.push("/* A mode scope paints its own ink and ground; any rule overrides it */");
  out.push(
    "@layer ds.base {",
    "  :where([data-mode]) {",
    "    color: var(--color-text);",
    "    background-color: var(--color-bg);",
    "  }",
    "}",
    "",
  );
  // No explicit mode: follow the OS. :root:not([data-mode]) outranks :root.
  out.push(`/* ${def.meta.modes.dark} when the page sets no mode and the OS prefers dark */`);
  out.push(
    "@media (prefers-color-scheme: dark) {",
    "  :root:not([data-mode]) {",
    "    color-scheme: dark;",
    indent(dark),
    "  }",
    "}",
    "",
  );
  // Paper prints: a page printed from dark mode takes the light values.
  out.push("/* Print — paper is always the light mode */");
  out.push(
    "@media print {",
    '  :root:not([data-mode]),',
    '  [data-mode="dark"] {',
    "    color-scheme: light;",
    indent(colorBlock(def, "light")),
    "  }",
    "}",
    "",
  );
  out.push(emitContrastCss((mode) => colorBlock(def, mode)));
  return out.join("\n");
};

// ── tokens-data.js ──────────────────────────────────────────────────────────
const themeData = (t) => {
  const roles = roleMap(t);
  const grounds = new Set([
    "bg",
    "bg-subtle",
    "surface",
    "surface-raised",
    "scrim",
    "border",
    "border-strong",
    "selection-bg",
    "cursor",
    "accent-subtle",
  ]);
  const tag = (r) => (r >= 7 ? "AAA" : r >= 4.5 ? "AA" : "fail");
  const swatchContrast = Object.fromEntries(MODES.map((m) => [m, {}]));
  for (const mode of MODES)
    for (const [role, v] of Object.entries(roles)) {
      if (grounds.has(role)) continue;
      const ratio = round2(contrast(v[mode], t.palette.bg[mode]));
      swatchContrast[mode][role] = { ratio, tag: tag(ratio) };
    }
  const contrastPairs = (t.contrast || []).map((c) => ({
    ...c,
    measured: round2(claimContrast(c, roles, t.palette)),
  }));
  return {
    meta: t.meta,
    palette: t.palette,
    syntax: t.syntax,
    status: t.status,
    chart: t.chart,
    overlay: t.overlay,
    shadowFloat: t.shadowFloat,
    ansi: t.ansi,
    pairs: t.pairs,
    swatchContrast,
    contrastPairs,
  };
};
export const emitTokensData = (core, theme) => {
  const { meta: defMeta, ...def } = themeData(theme);
  const data = {
    ...def,
    meta: { ...core.meta, theme: "jylhis", themeMeta: defMeta },
    groups: core.groups,
    typography: core.typography,
    spacing: core.spacing,
    layout: core.layout,
    texture: core.texture,
    radii: core.radii,
    breakpoints: core.breakpoints,
    zIndex: core.zIndex,
    borderWidth: core.borderWidth,
    focus: core.focus,
    density: core.density,
    motion: core.motion,
  };
  return (
    "// tokens-data.js — GENERATED from tokens/*.tokens.json. Do not edit by hand.\n" +
    "// Single theme: top level IS the theme. Includes contrastPairs + swatchContrast.\n" +
    "export const tokens = " +
    JSON.stringify(data, null, 2) +
    ";\n"
  );
};

// ── density.css ─────────────────────────────────────────────────────────────
// The data-density axis: three scopes on <html> (comfortable, default,
// compact). Only the box changes; type size does not. Row and control heights
// are the tokens components read (--cell-h, --control-h); the spacing steps
// below md are remapped with them. Values come from base.tokens.json#density.
export const emitDensityCss = (core) => {
  const d = core.density;
  const box = (tier) => {
    const t = d[tier];
    return [
      `  --cell-h: ${t.cellH};`,
      `  --control-h: ${t.controlH};`,
      `  --touch-min: ${t.touchMin};`,
      `  --density-gutter: ${t.gutter};`,
      `  --density-row-gap: ${t.rowGap};`,
    ];
  };
  const L = [];
  L.push(
    "/*",
    " * density.css — the data-density axis.",
    " *",
    " * Three scopes on <html>: comfortable, default, compact. Only the box changes;",
    " * type size does not. Row and control heights are the tokens components read",
    " * (--cell-h, --control-h); the spacing steps below md are remapped with them,",
    " * because a tighter row with the same gutters just looks cramped.",
    " *",
    " * 40px is the default floor and 32px the absolute one. 44px is the floor a",
    " * coarse pointer gets in place of the compact box, the guideline drawn for",
    " * imprecise thumbs on glass. Default rows are full-width with the whole row",
    " * as the target, and 40px buys a visible extra row on a phone.",
    " */",
    "",
  );
  // Every scope states every remapped step, a tier's own value or else the default's, so a scope
  // nested in another tier (compact inside comfortable) does not inherit the outer tier's steps.
  const steps = (tier) =>
    Object.entries({ ...d.default.space, ...d[tier].space }).map(([k, v]) => `  --space-${k}: ${v};`);
  L.push(":root,", '[data-density="default"] {', ...box("default"), ...steps("default"), "}", "");
  L.push('[data-density="comfortable"] {', ...box("comfortable"));
  L.push(...steps("comfortable"));
  L.push("}", "");
  L.push('[data-density="compact"] {', ...box("compact"));
  L.push(...steps("compact"));
  L.push("}", "");
  L.push(
    "/* Coarse pointers get the touch floor at default and compact density,",
    "   whatever the attribute says; comfortable is already above it. */",
    "@media (pointer: coarse) {",
    '  :root,',
    '  [data-density="default"],',
    '  [data-density="compact"] {',
    `    --cell-h: ${d.coarsePointerFloor};`,
    `    --control-h: ${d.coarsePointerFloor};`,
    `    --touch-min: ${d.coarsePointerFloor};`,
    "  }",
    "}",
    "",
  );
  return L.join("\n");
};

// ── gtk.css ─────────────────────────────────────────────────────────────────
// GTK3/4 Adwaita override, emitted per (theme, mode) polarity. Top-level
// @define-color only: GTK3 cannot parse custom properties, and GTK4 user CSS
// loads after the theme, so a .dark custom-prop block can never win. Polarity
// is chosen at install time by picking the file.
// mode "template" emits the same sheet with {{token:<role>}} and {{shade}}
// placeholders (platforms/gtk/jylhis.css.in): filling it with a mode's hexes
// gives that mode's sheet byte for byte, which is how a desktop's runtime theme
// layer recolours GTK without mapping hexes back to roles.
export const emitGtkCss = (t, mode) => {
  const tpl = mode === "template";
  const v = (r) => (tpl ? `{{token:${r}}}` : roleMap(t)[r][mode]);
  const fg = v("bg"); // foreground-on-fill is the opposite ground
  // A fill's label is its declared foreground pair (design(7) constraint 4).
  const on = (r) => v(t.pairs[r].fg);
  const shade = tpl ? "{{shade}}" : rgba(v("text"), 0.08);
  const L = [];
  L.push(
    `/* Jylhis GTK 3 / GTK 4 theme overrides — ${t.meta.name}`,
    // No "/*" inside this comment: GTK's CSS parser warns on it in every
    // GTK app.
    " * GENERATED from tokens/<set>.tokens.json. Do not edit by hand.",
    " * Install as ~/.config/gtk-3.0/gtk.css AND ~/.config/gtk-4.0/gtk.css",
    " * for the polarity this file carries (GTK has no runtime variant switch",
    " * for user CSS). Pair it with the matching gsettings color-scheme:",
    " * prefer-light for jylhis-light.css, prefer-dark for jylhis-dark.css.",
    " */",
    "",
  );
  L.push(
    "@define-color accent_color          " + v("accent") + ";",
    "@define-color accent_bg_color       " + v("accent") + ";",
    "@define-color accent_fg_color       " + on("accent") + ";",
    "@define-color accent_hover          " + v("accent-hover") + ";",
    "",
  );
  // Irreversible actions take `destructive`, never status red (constraint 7);
  // error_* below stays the status colour.
  L.push(
    "@define-color destructive_color     " + v("destructive") + ";",
    "@define-color destructive_bg_color  " + v("destructive") + ";",
    "@define-color destructive_fg_color  " + on("destructive") + ";",
    "@define-color success_color         " + v("status-ok") + ";",
    "@define-color success_bg_color      " + v("status-ok") + ";",
    "@define-color success_fg_color      " + fg + ";",
    "@define-color warning_color         " + v("status-warn") + ";",
    "@define-color warning_bg_color      " + v("status-warn") + ";",
    "@define-color warning_fg_color      " + fg + ";",
    "@define-color error_color           " + v("status-err") + ";",
    "@define-color error_bg_color        " + v("status-err") + ";",
    "@define-color error_fg_color        " + fg + ";",
    "",
  );
  L.push(
    "@define-color window_bg_color        " + v("bg") + ";",
    "@define-color window_fg_color        " + v("text") + ";",
    "@define-color view_bg_color          " + v("surface-raised") + ";",
    "@define-color view_fg_color          " + v("text") + ";",
    "@define-color headerbar_bg_color     " + v("surface") + ";",
    "@define-color headerbar_fg_color     " + v("text-heading") + ";",
    "@define-color headerbar_border_color " + v("border") + ";",
    "@define-color sidebar_bg_color       " + v("bg-subtle") + ";",
    "@define-color sidebar_fg_color       " + v("text") + ";",
    "@define-color card_bg_color          " + v("surface-raised") + ";",
    "@define-color popover_bg_color       " + v("surface-raised") + ";",
    "",
  );
  // libadwaita fills every named colour a sheet leaves out with stock grey,
  // which shows in unfocused windows, dialogs and the overview.
  L.push(
    "@define-color headerbar_backdrop_color         " + v("bg") + ";",
    "@define-color headerbar_shade_color            " + shade + ";",
    "@define-color sidebar_backdrop_color           " + v("bg-subtle") + ";",
    "@define-color sidebar_shade_color              " + shade + ";",
    "@define-color sidebar_border_color             " + v("border") + ";",
    "@define-color secondary_sidebar_bg_color       " + v("surface") + ";",
    "@define-color secondary_sidebar_fg_color       " + v("text") + ";",
    "@define-color secondary_sidebar_backdrop_color " + v("surface") + ";",
    "@define-color secondary_sidebar_shade_color    " + shade + ";",
    "@define-color secondary_sidebar_border_color   " + v("border") + ";",
    "@define-color card_fg_color                    " + v("text") + ";",
    "@define-color card_shade_color                 " + shade + ";",
    "@define-color popover_fg_color                 " + v("text") + ";",
    "@define-color popover_shade_color              " + shade + ";",
    "@define-color dialog_bg_color                  " + v("surface-raised") + ";",
    "@define-color dialog_fg_color                  " + v("text") + ";",
    "@define-color thumbnail_bg_color               " + v("surface-raised") + ";",
    "@define-color thumbnail_fg_color               " + v("text") + ";",
    "@define-color overview_bg_color                " + v("bg-subtle") + ";",
    "@define-color overview_fg_color                " + v("text") + ";",
    "",
  );
  L.push(
    "@define-color borders          " + v("border") + ";",
    "@define-color shade_color      " + shade + ";",
    "",
  );
  L.push(GTK_WIDGET_RULES);
  // GTK_WIDGET_RULES ends with its own newline; strip it here so the final
  // '+ \n' leaves exactly one EOF newline (the repo's end-of-file-fixer
  // contract — a trailing blank line made every generate run dirty).
  return L.join("\n").replace(/\n$/, "") + "\n";
};

// Polarity-free widget rules: every colour goes through @define-color or a
// GTK color function (shade/alpha), so the same text serves light and dark.
// No -gtk-icon-style here: "regular" swaps every symbolic icon for the icon
// theme's fixed-colour artwork, which GTK cannot recolour to the text colour.
// The focus ring names its widgets: a bare * also rings popovers and the text
// node inside an entry, on top of the ring the toolkit theme already draws.
const GTK_WIDGET_RULES = `/* ────────────────────────────────────
   Focus — design-components(7) Keyboard
   ──────────────────────────────────── */

button:focus-visible,
switch:focus-visible,
checkbutton:focus-visible,
radiobutton:focus-visible,
textview:focus-visible {
    outline: 2px solid @accent_color;
    outline-offset: 2px;
}

/* ────────────────────────────────────
   Selected — the universal language
   ──────────────────────────────────── */

row:selected,
treeview:selected,
list > row:selected,
.navigation-sidebar > row:selected {
    background: alpha(@accent_color, 0.15);
    color: @window_fg_color;
    box-shadow: inset 3px 0 0 @accent_color;
    border-radius: 0;
}

row:selected:focus {
    outline: none;
    box-shadow: inset 3px 0 0 @accent_color;
}

/* ────────────────────────────────────
   Buttons — flatten, warm
   ──────────────────────────────────── */

button {
    border-radius: 4px;
    transition: background 150ms cubic-bezier(0.25, 0.1, 0.25, 1);
}

button.suggested-action,
button.default {
    background: @accent_color;
    color: @accent_fg_color;
    border: 1px solid transparent;
}

button.suggested-action:hover {
    background: shade(@accent_color, 0.92);
}

button.destructive-action {
    background: @destructive_color;
    color: @destructive_fg_color;
}

/* ────────────────────────────────────
   Entry / input
   ──────────────────────────────────── */

entry {
    background: @view_bg_color;
}

/* ────────────────────────────────────
   Links — same as web
   ──────────────────────────────────── */

*:link,
button.link {
    color: @accent_color;
    text-decoration-color: alpha(@accent_color, 0.4);
}

*:link:hover,
button.link:hover {
    color: shade(@accent_color, 0.85);
}

/* ────────────────────────────────────
   Switches / checkbuttons
   ──────────────────────────────────── */

switch:checked {
    background: @accent_color;
}

check:checked,
radio:checked {
    background: @accent_color;
    color: @accent_fg_color;
}

/* ────────────────────────────────────
   Scrollbar
   ──────────────────────────────────── */

scrollbar slider {
    background: alpha(@window_fg_color, 0.25);
    border-radius: 3px;
    min-width: 8px;
    min-height: 8px;
}

scrollbar slider:hover {
    background: alpha(@window_fg_color, 0.45);
}

/* ────────────────────────────────────
   Nautilus path bar
   ──────────────────────────────────── */

.nautilus-pathbar {
    background-color: @sidebar_bg_color;
}
`;

// ── Plymouth ────────────────────────────────────────────────────────────────
// A script theme per mode: bg fill, a text-heading wordmark and an accent
// spinner. Plymouth's script API takes colours as 0-1 floats, so the values
// come from the tokens here and a palette change cannot leave them behind.
export const plymouthRgb = (hex) =>
  hexToRgb(hex)
    .map((c) => (c / 255).toFixed(3))
    .join(", ");
export const emitPlymouthTheme = (t, mode) => {
  const label = `${t.meta.name} ${mode.split("-").map((x) => x[0].toUpperCase() + x.slice(1)).join(" ")}`;
  return [
    `# ${label}. GENERATED from tokens/*.tokens.json. Do not edit by hand.`,
    "[Plymouth Theme]",
    `Name=${label}`,
    `Description=Jylhis design system, ${mode} mode. Text + spinner, no images.`,
    "ModuleName=script",
    "",
    "[script]",
    "ImageDir=.",
    "ScriptFile=jylhis.script",
    "",
  ].join("\n");
};
export const emitPlymouthScript = (t, mode) => {
  const hex = (r) => t.palette[r][mode];
  const [bg, ink, dot] = ["bg", "text-heading", "accent"].map((r) => plymouthRgb(hex(r)));
  const label = `${t.meta.name} ${mode.split("-").map((x) => x[0].toUpperCase() + x.slice(1)).join(" ")}`;
  return `# ${label}. GENERATED from tokens/*.tokens.json. Do not edit by hand.
#
# Text + spinner Plymouth theme with no image assets: every colour is a token.
# Background bg ${hex("bg")}, wordmark text-heading ${hex("text-heading")},
# spinner accent ${hex("accent")}.

# Solid-colour background fill.
Window.SetBackgroundTopColor(${bg});
Window.SetBackgroundBottomColor(${bg});

# Wordmark: Plymouth's default font; IBM Plex Mono is not shipped here.
title_image = Image.Text("JYLHIS", ${ink}, 1.0);
title = Sprite(title_image);
title.SetX(Window.GetWidth() / 2 - title_image.GetWidth() / 2);
title.SetY(Window.GetHeight() / 2 - title_image.GetHeight() / 2 - 32);

# Spinner: 8 dots on a circle, one highlighted at a time.
NUM_DOTS = 8;
RADIUS   = 28;
PI       = 3.14159265;
cx       = Window.GetWidth()  / 2;
cy       = Window.GetHeight() / 2 + 24;

for (i = 0; i < NUM_DOTS; i++) {
  dot_image[i] = Image.Text("●", ${dot}, 1.0);
  dot[i] = Sprite(dot_image[i]);
  angle = i * 2 * PI / NUM_DOTS;
  dot[i].SetX(cx + Math.Cos(angle) * RADIUS - dot_image[i].GetWidth()  / 2);
  dot[i].SetY(cy + Math.Sin(angle) * RADIUS - dot_image[i].GetHeight() / 2);
  dot[i].SetOpacity(0.20);
}

# Rotate the brightest dot around the ring at about 3 revolutions per second.
phase = 0;
fun refresh() {
  for (i = 0; i < NUM_DOTS; i++) {
    d = (i - Math.Int(phase) + NUM_DOTS) % NUM_DOTS;
    if (d == 0)      dot[i].SetOpacity(1.00);
    else if (d == 1) dot[i].SetOpacity(0.60);
    else if (d == 2) dot[i].SetOpacity(0.35);
    else             dot[i].SetOpacity(0.18);
  }
  phase = phase + 0.05;
  if (phase >= NUM_DOTS) phase = 0;
}
Plymouth.SetRefreshFunction(refresh);

# Hide on quit (the system has booted).
fun quit() {
  title.SetOpacity(0);
  for (i = 0; i < NUM_DOTS; i++) dot[i].SetOpacity(0);
}
Plymouth.SetQuitFunction(quit);
`;
};

// ── platform templates ──────────────────────────────────────────────────────
// A platform target is a committed template in platforms/_reference/ with
// {{token:<role>}} placeholders (the matugen syntax),
// filled per mode, plus slug renaming. Roles are the generator's keys (bg,
// syn-keyword, status-err, chart-1) and ansi-<slot>. A filter
// picks the form: none → #rrggbb, |bare → rrggbb, |gpl → "RRR GGG BBB".
const PLACEHOLDER = /\{\{token:([a-z0-9-]+)(?:\|([a-z]+))?\}\}/g;
export const templateRoles = (theme, mode) => {
  const out = {};
  for (const [role, e] of Object.entries(roleMap(theme))) out[role] = e[mode];
  for (const a of theme.ansi) out[`ansi-${a.name}`] = a[mode];
  return out;
};
const FILTERS = {
  hex: (h) => h,
  bare: (h) => h.slice(1),
  gpl: (h) => hexToRgb(h).map((c) => String(c).padStart(3)).join(" "),
};
// Every {{…}} in a template, checked: [text, problem] for each malformed one
// (bad role syntax, unknown filter); `roles` adds an unknown-role check.
export const templateProblems = (text, roles) =>
  [...text.matchAll(/\{\{[^{}]*(\}\})?/g)].flatMap(([raw, closed]) => {
    if (!closed) return [[raw, "is an unterminated placeholder"]];
    const m = /^\{\{token:([a-z0-9-]+)(?:\|([a-z]+))?\}\}$/.exec(raw);
    if (!m) return [[raw, "is not {{token:<role>}} or {{token:<role>|<filter>}}"]];
    if (m[2] && !FILTERS[m[2]]) return [[raw, `names unknown filter |${m[2]}`]];
    if (roles && !(m[1] in roles)) return [[raw, "names an unknown role"]];
    return [];
  });
export const fillTemplate = (text, theme, mode) => {
  const roles = templateRoles(theme, mode);
  const [bad] = templateProblems(text, roles);
  if (bad) throw new Error(`template placeholder ${bad[0]} ${bad[1]}`);
  return text.replace(PLACEHOLDER, (_, role, filter = "hex") =>
    FILTERS[filter](roles[role].toLowerCase()),
  );
};
export const renameSlugs = (text, toTheme, mode) => {
  const label = `${toTheme.meta.name} ${mode.split("-").map((x) => x[0].toUpperCase() + x.slice(1)).join(" ")}`;
  return text
    .replaceAll("jylhis-sheet", `jylhis-${mode}`)
    .replaceAll("jylhis-field", `jylhis-${mode}`)
    .replaceAll("JylhisSheet", outPath("{P}", mode))
    .replaceAll("JylhisField", outPath("{P}", mode))
    .replaceAll("Jylhis Sheet", label)
    .replaceAll("Jylhis Field", label)
    .replaceAll("Jylhis Mono Dark", label);
};

// Template registry: [templateLight, templateDark, outPattern]
// Ref paths keep their hand-tuned `sheet`/`field` names; output patterns are
// {m} = light|dark and {P} = JylhisLight|JylhisDark (single theme, no {t}).
export const TARGETS = [
  [
    "platforms/_reference/rofi/jylhis-sheet.rasi",
    "platforms/_reference/rofi/jylhis-field.rasi",
    "platforms/rofi/jylhis-{m}.rasi",
  ],
  [
    "platforms/_reference/hyprland/jylhis-sheet.lua",
    "platforms/_reference/hyprland/jylhis-field.lua",
    "platforms/hyprland/jylhis-{m}.lua",
  ],
  [
    "platforms/_reference/gimp/jylhis-sheet.gpl",
    "platforms/_reference/gimp/jylhis-field.gpl",
    "platforms/gimp/jylhis-{m}.gpl",
  ],
  [
    "platforms/_reference/kvantum/JylhisSheet.kvconfig",
    "platforms/_reference/kvantum/JylhisField.kvconfig",
    "platforms/kvantum/{P}/{P}.kvconfig",
  ],
  [
    "platforms/_reference/mako/config-sheet",
    "platforms/_reference/mako/config",
    "platforms/mako/config-{m}",
  ],
  [
    "platforms/_reference/waybar/style-sheet.css",
    "platforms/_reference/waybar/style.css",
    "platforms/waybar/style-{m}.css",
  ],
  [
    "platforms/_reference/bat/jylhis-sheet.tmTheme",
    "platforms/_reference/bat/jylhis-field.tmTheme",
    "platforms/bat/jylhis-{m}.tmTheme",
  ],
  [
    "platforms/_reference/emacs/jylhis-sheet-theme.el",
    "platforms/_reference/emacs/jylhis-field-theme.el",
    "platforms/emacs/jylhis-{m}-theme.el",
  ],
];
export const outPath = (pattern, mode) => {
  const P = "Jylhis" + mode.split("-").map((x) => x[0].toUpperCase() + x.slice(1)).join("");
  return pattern.replaceAll("{m}", mode).replaceAll("{P}", P);
};

// The metric-matched fallback @font-face rules of a manifest, as lines.
export const emitFontFallbackFaces = (manifest) =>
  manifest
    .filter((f) => f.subset === "fallback")
    .flatMap((f) => [
      "@font-face {",
      `  font-family: "${f.family}";`,
      `  src: ${f.local.map((n) => `local("${n}")`).join(", ")};`,
      `  size-adjust: ${f.sizeAdjust}%;`,
      `  ascent-override: ${f.ascentOverride}%;`,
      `  descent-override: ${f.descentOverride}%;`,
      `  line-gap-override: ${f.lineGapOverride}%;`,
      "}",
    ]);

// fonts.css from fonts/manifest.json: one @font-face per entry, sorted for
// stable output. A latin-ext entry sorts before latin. Entries with subset "fallback" have no
// file: they become metric-matched local() faces that keep the layout still while the web font
// loads. Put "<family> Fallback" after the family in a font stack to use one.
export const emitFontsCss = (manifest) => {
  const manifestAll = manifest;
  manifest = manifest.filter((f) => f.subset !== "fallback");
  const key = (f) => [f.family, f.weight.padStart(4, "0"), f.style, f.subset === "latin" ? 1 : 0].join("|");
  const faces = [...manifest].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  const families = [...new Set(faces.map((f) => f.family))];
  const L = [
    "/*",
    " * fonts.css: self-hosted fonts (all OFL; see fonts/LICENSE-*.txt).",
    " * Generated by scripts/generate.mjs from fonts/manifest.json. Do not edit.",
    ...families.map((fam) => {
      const w = [...new Set(faces.filter((f) => f.family === fam).map((f) => f.weight))];
      return ` *   ${fam}: ${w.join(", ")}`;
    }),
    " *",
    " * woff2 files built by nix/webfonts.nix (just fonts): Fira Sans and IBM Plex",
    " * Mono subset from nixpkgs, variable Jost and Newsreader from @fontsource-variable.",
    " * Latin only; it covers Finnish (ä ö å Ä Ö Å) and Š š Ž ž. Other scripts fall back.",
    " * The \"<family> Fallback\" faces at the end are local() system fonts scaled to the metrics of",
    " * the web font (size-adjust and the ascent, descent and line-gap overrides).",
    " */",
  ];
  for (const f of faces) {
    L.push(
      "@font-face {",
      `  font-family: "${f.family}";`,
      `  font-style: ${f.style};`,
      "  font-display: swap;",
      `  font-weight: ${f.weight};`,
      `  src: url("./fonts/${f.file}") format("woff2");`,
      `  unicode-range: ${f.unicodeRange};`,
      "}",
    );
  }
  L.push(...emitFontFallbackFaces(manifestAll));
  return L.join("\n") + "\n";
};

// Contrast is independent of mode, and a nested [data-mode] scope takes the contrast palette of
// its own mode. Screen-only dark selection leaves print on Paper.
export const emitContrastCss = (block, classModes = false) => {
  const out = [];
  const emit = (selector, mode) => out.push(selector + " {", block(mode),
    "  --border-hairline: 2px;", "  --border-rule: 2px;", "  --border-bevel: 2px;",
    "  --border-focus: 3px;", "  --focus-ring-width: 3px;", "}");
  const palettes = (root) => {
    emit(root, "light-contrast");
    out.push(root + " :where(a) { text-decoration-thickness: 3px; }",
      root + " .ds-halftone { background-image: none; }");
    out.push("@media screen {");
    emit(root + '[data-mode="dark"]' + (classModes ? ", " + root + ".dark" : ""), "dark-contrast");
    out.push("}", "@media screen and (prefers-color-scheme: dark) {");
    emit(root + ":not([data-mode])" + (classModes ? ":not(.light):not(.dark)" : ""), "dark-contrast");
    out.push("}");
    // A scope inside the page picks its own mode, so it needs its own contrast palette.
    const scope = (mode) =>
      `${root} [data-mode="${mode}"]` + (classModes ? `, ${root} .${mode}` : "");
    out.push("@media screen {");
    emit(scope("dark"), "dark-contrast");
    out.push("}");
    emit(scope("light"), "light-contrast");
    if (classModes) {
      out.push("@media print {");
      emit(root + ":not([data-mode]):not(.light):not(.dark)", "light-contrast");
      out.push("}");
    }
  };
  palettes(':root[data-contrast="more"]');
  out.push("@media (prefers-contrast: more) {");
  palettes(":root:not([data-contrast])");
  out.push("}");
  return out.join("\n");
};
