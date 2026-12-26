// What each component does with its props, for the ones no other file covers, and two rules that
// hold for every component: className and other attributes reach it, and its classes have a style.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { act, assert, component, css, equal, h, key, render, root, test } from "./harness.mjs";

const names = readdirSync(`${root}/components`).filter((n) =>
  existsSync(`${root}/components/${n}/${n}.jsx`));
const ds = {};
for (const n of names) Object.assign(ds, await component(n));

const text = (el, sel) => [...el.querySelectorAll(sel)].map((n) => n.textContent.trim()).join("|");

const tabs = [{ id: "a", label: "A", panel: "a" }];
const least = {
  Accordion: { items: [] }, Alert: { title: "t" }, BarChart: { data: [] }, Breadcrumb: { items: [] },
  Callout: { label: "l" }, Changelog: { entries: [] }, Checkbox: { label: "l" }, CodeBlock: { children: "x" },
  CvEntry: { role: "r", start: "2020" }, Drawer: { title: "t" }, Field: { label: "l" }, Link: { href: "#" },
  Icon: { name: "check" }, IndexPanel: { items: [] }, Legend: { items: [] }, ManLabel: { title: "a", section: 1 },
  Menu: { trigger: "t", label: "l", items: [] }, Modal: { title: "t" }, Pagination: { page: 1, pageCount: 3 },
  Progress: { label: "l" }, RadioGroup: { legend: "l", options: ["a"] }, Rail: { items: [] },
  Segmented: { options: ["a"], label: "l" }, Select: { label: "l", options: ["a"] }, SkillMatrix: { groups: [] },
  Slider: { label: "l" }, StatusBadge: { status: "active" }, Steps: { steps: [] }, Switch: { label: "l" },
  TagList: { tags: ["a"] },
  Table: { columns: [], rows: [] }, Tabs: { tabs }, Tooltip: { content: "c", children: h("button", null, "b") },
};
// FieldHelp and RequiredWord are parts of the controls, Popover has panelProps and triggerProps.
const parts = new Set(["FieldHelp", "RequiredWord", "Popover"]);

test("every component gives className and data attributes to an element of its own", async () => {
  const lost = [];
  for (const [name, C] of Object.entries(ds)) {
    if (!/^[A-Z]/.test(name) || parts.has(name) || typeof C !== "function") continue;
    const el = h(C, { ...least[name], className: "mine", "data-mine": "yes" });
    const { container } = await render(name === "Row" ? h("ul", null, el) : el);
    const got = container.querySelector(".mine[data-mine=yes]");
    if (!got || !/\bds-/.test(got.className.baseVal ?? got.className)) lost.push(name);
  }
  equal(lost.join(", "), "", "className or data attribute lost");
});

test("every literal class of a component has a rule in the stylesheets", () => {
  const sheets = ["components/components.css", "colors_and_type.css", "elements.css", "motion.css"].map(css).join("\n");
  const known = new Set([...sheets.matchAll(/\.(ds-[\w-]*\w)/g)].map((m) => m[1]));
  // Hooks for scripts and tests, or a plain variant of a styled base: they need no rule.
  const bare = new Set([
    "ds-barchart__label", "ds-check__label", "ds-cv__range", "ds-footer__end", "ds-input", "ds-progress__label",
    "ds-row__title",
    "ds-skills__value", "ds-status__glyph", "ds-table--zebra", "ds-tabs", "ds-tabs--rail",
  ]);
  const missing = new Set();
  for (const n of names) {
    const src = readFileSync(`${root}/components/${n}/${n}.jsx`, "utf8").replace(/\/\/.*$/gm, "");
    for (const [, c] of src.matchAll(/["' ](ds-[a-z0-9]+(?:-{1,2}[a-z0-9]+|__[a-z0-9]+)*)(?=["' ])/g))
      if (!known.has(c) && !bare.has(c)) missing.add(`${n}: ${c}`);
  }
  equal([...missing].join(", "), "", "class without a rule");
});

test("BarChart: finite bars share one scale, other values say so, the table repeats them", async () => {
  const data = [{ label: "a", value: 6 }, { label: "b", value: -3 }, { label: "c", value: null }, { label: "d", value: 0 }];
  const { container } = await render(h(ds.BarChart, { data, emptyLabel: "leer", valueHeader: "Wert" }));
  const bars = [...container.querySelectorAll(".ds-barchart__fill")];
  equal(bars.length, 2, "bars");
  equal(Math.round(parseFloat(bars[0].style.inlineSize)), 67, "6 of a range of 9");
  equal(Math.round(parseFloat(bars[1].style.inlineSize)), 33, "-3 of a range of 9");
  equal(text(container, ".ds-barchart__value"), "6|-3|leer|0", "readings");
  equal(text(container, "td"), "6|-3|leer|0", "table");
  equal(text(container, "thead th"), "Label|Wert", "headers");
});

test("BarChart: a value above max stretches the scale; sort leaves the caller's array alone", async () => {
  const data = [{ label: "a", value: 5 }, { label: "b", value: 20 }];
  const { container } = await render(h(ds.BarChart, { data, max: 10, sort: true }));
  equal(text(container, ".ds-barchart__label"), "b|a", "sorted");
  equal(data[0].label, "a", "the caller's order");
  equal(container.querySelector(".ds-barchart__fill").style.inlineSize, "100%", "the largest bar");
});

test("Card: the title link is the one link, at the asked heading level", async () => {
  const { container } = await render(h(ds.Card, { title: "T", href: "#x", headingLevel: 2, meta: "m", footer: "f" }, "b"));
  equal(container.querySelectorAll("a").length, 1, "links");
  equal(container.querySelector("h2 > a").getAttribute("href"), "#x", "href");
  assert(container.querySelector("article.ds-card--link"), "link card");
  const plain = await render(h(ds.Card, { title: "T" }));
  assert(!plain.container.querySelector("a, .ds-card--link"), "a card without href has a link");
});

test("Cell: a link, a button or a plain row, and selected is announced", async () => {
  let n = 0;
  const { container } = await render(h("div", null,
    h(ds.Cell, { label: "a", value: "1", href: "#a", selected: true }),
    h(ds.Cell, { label: "b", value: 0, onClick: () => n++ }), h(ds.Cell, { label: "c", value: "3" })));
  const [a, b, c] = container.querySelectorAll(".ds-cell");
  equal([a, b, c].map((x) => x.tagName).join(), "A,BUTTON,DIV", "elements");
  equal(a.getAttribute("aria-current"), "true", "selected");
  assert(!b.hasAttribute("aria-current"), "an unselected row is announced as current");
  equal(b.type, "button", "type");
  equal(b.querySelector(".ds-cell__value").textContent, "0", "a value of 0 is printed");
  await act(() => b.click());
  equal(n, 1, "onClick");
  assert(!c.querySelector(".ds-cell__affordance"), "a plain row looks operable");
});

test("CellGroup and Descriptions: headings at the asked level, terms and values in pairs", async () => {
  const { container } = await render(h("div", null,
    h(ds.CellGroup, { label: "g", headingLevel: 4 }, h(ds.Cell, { label: "a" })),
    h(ds.Descriptions, { title: "d", headingLevel: 5, columns: 2, items: [{ term: "t", value: "v", numeric: true, span: 2 }] })));
  equal(text(container, "h4"), "g", "group");
  equal(text(container, "h5"), "d", "descriptions");
  equal(text(container, "dt") + text(container, "dd"), "tv", "pair");
  assert(container.querySelector(".ds-descriptions__desc--numeric"), "numeric");
});

test("Divider, Empty, Halftone, Kbd, Mark, ManLabel, Plate, Legend and Terminal print what they get", async () => {
  const { container } = await render(h("div", null,
    h(ds.Divider), h(ds.Empty, { action: h("a", { href: "#" }, "add") }, "nothing"), h(ds.Halftone, null, "dots"),
    h(ds.Kbd, { keys: ["Ctrl", "K"] }), h(ds.Mark), h(ds.ManLabel, { title: "ls", section: 1 }),
    h(ds.Plate, { corner: "l", cornerRight: "r", scale: "s" }, "p"),
    h(ds.Legend, { title: "key", items: [{ name: "n", value: "v", color: "#777" }] }),
    h(ds.Terminal, { title: "sh" }, h(ds.TerminalLine, { cwd: "~", cmd: "ls" }, "out"))));
  assert(container.querySelector(".ds-divider-label"), "divider");
  equal(text(container, ".ds-empty"), "nothingadd", "empty");
  equal(text(container, ".ds-halftone__panel"), "dots", "halftone");
  equal(text(container, "kbd"), "Ctrl|K", "keys");
  equal(container.querySelector(".ds-mark").textContent, "jy", "mark");
  equal(text(container, ".ds-man-label"), "ls(1)", "man label");
  equal(text(container, ".ds-plate__head span"), "l|r", "plate head");
  equal(text(container, ".ds-legend__name, .ds-legend__value"), "n|v", "legend");
  equal(text(container, ".ds-term__out"), "out", "terminal output");
});

test("required: every control shows the word and tells the browser", async () => {
  const p = { required: true, requiredLabel: "nötig" };
  const { container } = await render(h("div", null,
    h(ds.Field, { label: "a", ...p }), h(ds.Select, { label: "b", options: ["x"], ...p }),
    h(ds.Checkbox, { label: "c", ...p }), h(ds.RadioGroup, { legend: "d", options: ["x", "y"], ...p })));
  equal(text(container, ".ds-required"), "nötig|nötig|nötig|nötig", "words");
  for (const w of container.querySelectorAll(".ds-required")) equal(w.getAttribute("aria-hidden"), "true", "hidden");
  equal(container.querySelectorAll("input[required], select[required]").length, 5, "required controls");
  const none = await render(h(ds.Field, { label: "a" }));
  assert(!none.container.querySelector(".ds-required"), "an optional field says required");
});

test("Button: loading stays focusable, says busy and swallows the press; danger draws its glyph", async () => {
  let n = 0;
  const { container } = await render(h("div", null,
    h(ds.Button, { loading: true, onClick: () => n++ }, "Save"), h(ds.Button, { variant: "danger" }, "Delete")));
  const [busy, danger] = container.querySelectorAll("button");
  assert(!busy.disabled, "a disabled button drops the focus");
  equal(busy.getAttribute("aria-disabled") + busy.getAttribute("aria-busy"), "truetrue", "state");
  await act(() => busy.click());
  equal(n, 0, "presses while loading");
  assert(danger.querySelector("svg"), "danger without a glyph");
});

test("Tabs: modified arrows are the browser's; ids with a space still name the panel", async () => {
  const two = [{ id: "my tab", label: "A", panel: "a" }, { id: "b", label: "B", panel: "b" }];
  const { container } = await render(h(ds.Tabs, { tabs: two }));
  const [a, b] = container.querySelectorAll("[role=tab]");
  await act(() => a.focus());
  await key(a, "ArrowRight", { altKey: true });
  equal(a.getAttribute("aria-selected"), "true", "Alt+Right moved the selection");
  equal(container.querySelector("[role=tabpanel]").id, a.getAttribute("aria-controls"), "panel id");
  await key(a, "ArrowRight");
  equal(b.getAttribute("aria-selected"), "true", "ArrowRight");
});

test("Pagination: a page from a URL is read as a number and kept in range", async () => {
  for (const [page, want] of [["2", "2"], [99, "3"], [-4, "1"], ["x", "1"]]) {
    const { container } = await render(h(ds.Pagination, { page, pageCount: 3 }));
    equal(text(container, "[aria-current=page]"), want, `page ${page}`);
  }
});

test("CvEntry: the range uses the word, bare years give no duration, every word is a prop", async () => {
  const cv = async (props) => {
    const { container } = await render(h(ds.CvEntry, { role: "r", ...props }));
    return container.querySelector(".ds-cv__when").textContent;
  };
  const now = "2026-12-25";
  assert((await cv({ start: "2025-05", end: "present", now })).startsWith("May 2025 to present"), "range");
  equal(await cv({ start: "2019", end: "2021" }), "2019 to 2021", "bare years");
  const de = await cv({
    start: "2025-05", now, toLabel: "bis", presentLabel: "heute",
    monthNames: ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"],
    formatDuration: (y, m) => `${y} J ${m} M`,
  });
  assert(/^Mai 2025 bis heute.*1 J 8 M/.test(de), `German: ${de}`);
});

test("Alert and Result: the kind is always written, in the caller's word", async () => {
  const { container } = await render(h("div", null,
    h(ds.Alert, { kind: "warn", title: "Disk" }, "b"), h(ds.Alert, { kind: "warn", kindLabel: "Achtung" }, "b"),
    h(ds.Result, { kind: "err", kindLabel: "Fehler", title: "t" }), h(ds.Result, { kind: "nope", title: "t" })));
  equal(text(container, ".ds-alert__head"), "warning: Disk|Achtung", "alerts");
  assert(text(container, ".ds-result__label").startsWith("Fehler"), "result word");
  assert(container.querySelector(".ds-result--info"), "an unknown kind is info");
});
