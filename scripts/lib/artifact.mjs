// artifact.mjs: what an export may touch inside the artifact's project/ folder.
const { existsSync, mkdirSync, readdirSync, rmSync } =
  globalThis.process.getBuiltinModule("node:fs");
const { join } = globalThis.process.getBuiltinModule("node:path");
import { MODES, baseMode } from "./tokens.mjs";
import { emitTokensCss } from "./emit.mjs";

// The artifact owns these files; the exporter never writes them, so it must not
// delete them either.
export const ARTIFACT_OWNED = ["design-system.json"];

// Empty project/ for a fresh export, keeping the files the artifact owns.
export const clearProject = (project) => {
  if (!existsSync(project)) return mkdirSync(project, { recursive: true });
  for (const entry of readdirSync(project)) {
    if (ARTIFACT_OWNED.includes(entry)) continue;
    rmSync(join(project, entry), { recursive: true, force: true });
  }
};

// The artifact's theme list, names read from the theme meta ("Paper — ink on
// off-white" names the mode "Paper"). Contrast is exported as two further palettes.
export const modeThemes = (theme) =>
  MODES.map((id) => ({ id, name: theme.meta.modes[baseMode(id)].split(" — ")[0] +
    (id.endsWith("-contrast") ? ", more contrast" : "") }));

// The CSS custom properties tokens.css declares, per mode: Map of name → value.
export const cssVars = (core, theme) => {
  const css = emitTokensCss(core, theme);
  const block = (sel) => {
    const start = css.indexOf(`${sel} {`);
    const body = css.slice(start, css.indexOf("\n}", start));
    return new Map([...body.matchAll(/^\s*--([\w-]+):\s*(.+?);/gm)].map((m) => [m[1], m[2]]));
  };
  const light = block(":root");
  const dark = block('[data-mode="dark"]');
  return { light, dark,
    "light-contrast": block(':root[data-contrast="more"]'),
    "dark-contrast": block(':root[data-contrast="more"][data-mode="dark"]'),
  };
};

// The web font files of a fonts/manifest.json as [family, file, weight, style, unicodeRange][]:
// every slice (latin and latin-ext), never the fallback entries, which have no file.
export const fontFiles = (manifest) =>
  manifest
    .filter((f) => f.file && f.subset !== "fallback")
    .map((f) => [f.family, f.file, f.weight, f.style, f.unicodeRange]);

// The artifact's tokens.json (list-shaped), values exactly as tokens.css
// declares them. `fonts` is fontFiles() output; it needs no mandoc.
export const buildTokens = ({ core, theme, fonts: FONTS, sha, date, base = {} }) => {
  const palettes = cssVars(core, theme);
  const { light } = palettes;
  const values = (name) => Object.fromEntries(MODES.map((m) => [m, palettes[m].get(name)]));

  const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/\.?$/, ".") : "");
  const roleNote = (name) => {
    const base = name.replace(/^color-/, "");
    const derived = {
      "code-bg": "Code fill; follows bg-subtle.",
      "code-text": "Code text on code-bg; follows text.",
      "code-border": "Code hairline; follows border.",
      "syntax-tag": "Markup tags in code; follows syntax-type.",
      scrim: "Overlay behind modals and sheets.",
    };
    const overlay = theme.overlay?.[base];
    if (overlay) return sentence(overlay.notes ?? "");
    if (derived[base]) return derived[base];
    const fg = /^(.+)-foreground$/.exec(base);
    if (fg) return `Text on a ${fg[1]} fill, contrast-guaranteed.`;
    const chart = theme.chart?.[base];
    if (chart) return sentence(chart.notes ?? "");
    const ramp = /^(.+)-([1-7])$/.exec(base);
    if (ramp) return `Ramp step ${ramp[2]} of 7 for ${ramp[1]}. Use the semantic role, not the step.`;
    const role = base.replace(/^syntax-/, "syn-");
    const e = theme.palette[role] ?? theme.syntax[role] ?? theme.status[role];
    return sentence(e?.notes ?? e?.modus ?? "");
  };

  // The usage of a non-colour token: its $description in base.tokens.json, read by its
  // CSS name (layout-gap is layout.gap, focus-ring-width is focus.width). The syntax
  // emphasis pairs are derived from their syntax role, so their note is too.
  const otherNote = (name) => {
    const syn = /^syntax-(.+)-(weight|style)$/.exec(name);
    if (syn) return `Font ${syn[2]} of ${syn[1]} tokens in code, paired with color-syntax-${syn[1]}.`;
    const [, group, key] = /^(layout|border|z|breakpoint|focus-ring)-(.+)$/.exec(name) ?? [];
    const entry = group && base[group === "focus-ring" ? "focus" : group]?.[key];
    return sentence(entry?.$description ?? "");
  };
  const colors = [];
  for (const [i, slot] of theme.ansi.entries())
    colors.push({ name: `ansi-${i}`, value: Object.fromEntries(MODES.map((m) => [m, slot[m]])),
      usage: slot.role ?? "" });
  const shadow = [];
  const other = {};
  const family = (name) =>
    [
      ["layout-", "layout"],
      ["border-", "borderWidth"],
      ["z-", "zIndex"],
      ["breakpoint-", "breakpoint"],
      ["focus-ring-", "focus"],
      ["syntax-", "syntaxEmphasis"],
    ].find(([p]) => name.startsWith(p))?.[1];
  for (const [name, value] of light) {
    if (name.startsWith("color-")) {
      colors.push({ name, value: values(name), usage: roleNote(name) });
    } else if (name.startsWith("shadow-")) {
      const usage = {
        "shadow-raised": "Resting depth: cards, plates, alerts, callouts, code and terminal blocks.",
        "shadow-keycap": "Buttons only: lit top edge, shaded bottom band, raised drop. Pressing removes it.",
      }[name] ?? "Only for objects that leave the flow: modals, sheets, popovers, toasts.";
      shadow.push({ name, value: values(name), usage });
    } else if (!/^(space|radius|font|transition|cell|control|touch)-/.test(name) && !/var\(/.test(value)) {
      const fam = family(name);
      if (fam) (other[fam] ??= []).push({ name, value, usage: otherNote(name) });
    }
  }
  const scale = (prefix, notes) =>
    [...light]
      .filter(([n]) => n.startsWith(prefix))
      .map(([name, value]) => ({ name, value, usage: notes[name.slice(prefix.length)] }));
  const SPACE = {
    "2xs": "Hairline gaps and chip insets.",
    xs: "Tight inline gaps.",
    sm: "Row gap; small control padding.",
    md: "Default gutter and card padding.",
    lg: "Comfortable gutter; between blocks.",
    xl: "Plate padding; section spacing.",
    "2xl": "Between page sections.",
    "3xl": "Page-level separation.",
  };
  const RADIUS = {
    none: "Rules, table cells, the halftone field.",
    default: "Everything with corners: buttons, fields, panels, tags, bars. The only corner in the system.",
  };
  const radius = Object.keys(RADIUS).map((k) => ({
    name: k === "default" ? "radius" : `radius-${k}`,
    value: core.radii[k] === "0px" ? "0" : core.radii[k],
    usage: RADIUS[k],
  }));
  // The artifact keeps the control box and the halftone field in its layout list.
  const LAYOUT = [
    ["control-h", core.density.default.controlH, "Control height at default density. 48px comfortable, 32px compact; never below 32px."],
    ["touch-min", core.density.coarsePointerFloor, "Minimum touch box on coarse pointers."],
    ["halftone-pitch", core.texture.halftonePitch, "Dot spacing of the halftone field."],
    ["halftone-dot-radius", core.texture.halftoneDotRadius, "Dot radius of the halftone field."],
  ];
  const layout = [
    ...(other.layout ?? []),
    ...LAYOUT.map(([name, value, usage]) => ({ name, value, usage })),
  ];
  delete other.layout;

  const T = core.typography;
  const spacing0 = (v) => (parseFloat(v) === 0 ? "0" : v);
  const USAGE = {
    display: "Page title, once per page.",
    h1: "Section headings.",
    h2: "Panel and sub-section headings.",
    h3: "Minor headings, one step above h4.",
    h4: "Smallest Jost size. Below this, use body weight 600 instead.",
    lead: "Intro paragraph under the display title.",
    body: "Prose. Measure 65ch.",
    ui: "Navigation, buttons, form labels.",
    "ui-strong": "Primary button label, emphasis in UI.",
    small: "Captions and help text in text-muted.",
    data: "Tables, dates, readouts. Dense: line-height 1.3.",
    label: "Table heads and small labels, lowercase. Floor size.",
    code: "Code blocks and inline code.",
  };
  const style = (name) => {
    const { fontSize, lineHeight, fontWeight, letterSpacing } = T.styles[name];
    const ls = letterSpacing ? { letterSpacing: spacing0(letterSpacing) } : {};
    return { name, fontSize, lineHeight, fontWeight, ...ls, usage: USAGE[name] };
  };
  const GROUPS = [
    ["Display", "display", ["display", "h1", "h2", "h3", "h4"]],
    ["Text", "body", ["lead", "body", "ui", "ui-strong", "small"]],
    ["Data", "mono", ["data", "label", "code"]],
  ];
  const type = {
    fonts: FONTS.map(([fam, file, weight, fontStyle, unicodeRange]) => ({
      family: fam,
      file: `fonts/${file}`,
      weight,
      style: fontStyle,
      ...(unicodeRange ? { unicodeRange } : {}),
    })),
    families: Object.fromEntries(["display", "body", "mono", "numeric"].map((k) => [k, light.get(`font-${k}`)])),
    groups: GROUPS.map(([name, family, names]) => ({ name, family, styles: names.map(style) })),
  };
  const tokens = {
    name: "Jylhis",
    version: 3,
    meta: { source: "github", repo: "Jylhis/design", ref: `main@${sha}`, package: ".", synced: date },
    color: { themes: modeThemes(theme), tokens: colors },
    type,
    spacing: { note: "4px grid with a 2px micro-step; remaps under data-density below lg.", tokens: scale("space-", SPACE) },
    radius: { note: core.radii.notes, tokens: radius },
    layout: { tokens: layout },
    shadow: { tokens: shadow },
    ...Object.fromEntries(Object.entries(other).map(([k, v]) => [k, { tokens: v }])),
  };
  return tokens;
};
