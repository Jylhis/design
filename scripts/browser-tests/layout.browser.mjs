// Narrow screens, long words, touch boxes, right to left, forced colours, icons and print.
import { assert, equal, near, test } from "./harness.mjs";

const active = (p) => p.eval(() => document.activeElement?.dataset?.t ?? document.activeElement?.tagName);

test("Button: loading keeps the focus and ignores a press", {}, async (p) => {
  await p.mount((h, ds, R) => {
    const [n, setN] = R.useState(0);
    return h("div", null, h("output", null, n),
      h(ds.Button, { loading: n > 0, onClick: () => setN(n + 1), "data-t": "b" }, "Save"));
  });
  await p.click("[data-t=b]");
  await p.key("Enter");
  equal(await active(p), "b", "focus while loading");
  equal(await p.eval(() => document.querySelector("output").textContent), "1", "presses");
});

const rail = (h, ds) => h("div", null,
  h(ds.Rail, { items: [1, 2, 3].map((i) => ({ id: `s${i}`, label: `Section ${i}` })), activeId: "s1" }),
  Array.from({ length: 30 }, (_, i) => h("p", { key: i }, h("a", { href: "#x", "data-t": `l${i}` }, `link ${i}`))));

test("Rail: on a phone the strip comes before the sheet, Escape closes it", { width: 390, height: 700 }, async (p) => {
  await p.mount(rail);
  await p.key("Tab");
  equal(await p.focused(), "ds-btn ds-btn--ghost ds-rail__toggle", "the first Tab");
  await p.key("Enter");
  await p.key("Tab");
  equal(await p.focused(), "ds-rail__link", "Tab from the strip into the open sheet");
  await p.key("Escape");
  equal(await p.eval(() => document.querySelector(".ds-rail__toggle").ariaExpanded), "false", "expanded");
  equal(await p.focused(), "ds-btn ds-btn--ghost ds-rail__toggle", "focus after Escape");
});

test("Rail: the phone strip never covers the focused link", { width: 390, height: 700 }, async (p) => {
  await p.mount(rail);
  await p.key("Tab");
  for (let i = 0; i < 30; i++) await p.key("Tab");
  const [link, strip] = [await p.eval(() => document.activeElement.getBoundingClientRect().bottom), await p.box(".ds-rail")];
  equal(await active(p), "l29", "the last link");
  assert(link <= strip.top, `the link ends at ${link}, the strip starts at ${strip.top}`);
});

test("Rail: Escape closes the column that focus opened", {}, async (p) => {
  await p.mount(rail);
  await p.eval(() => document.querySelector(".ds-rail__link").focus());
  equal(await p.style(".ds-rail", "clip-path"), "inset(0px)", "open clip");
  await p.key("Escape");
  assert((await p.style(".ds-rail", "clip-path")) !== "inset(0px)", "still open after Escape");
});

test("Navbar: the phone menu closes when Tab leaves it", { width: 390 }, async (p) => {
  await p.mount((h, ds) => h("div", null,
    h(ds.Navbar, { brand: "b", links: [{ href: "#a", label: "A" }] }), h("a", { href: "#x", "data-t": "after" }, "x")));
  await p.click("summary");
  await p.key("Tab");
  await p.key("Tab");
  equal(await active(p), "after", "focus");
  assert(!(await p.eval(() => document.querySelector("details").open)), "the menu still covers the page");
});

// One entry per component that prints a caller's text: a word that cannot break must not widen the page.
const long = (h, ds) => {
  const w = "Donaudampfschifffahrtsgesellschaftskapitaenswitwenversicherung";
  const noop = () => {};
  const list = [
    h(ds.Accordion, { items: [{ title: w, meta: "12 items", content: w, open: true }] }),
    h(ds.Alert, { title: w, onDismiss: noop }, w),
    h(ds.BarChart, { data: [{ label: w, value: 3 }], caption: w }),
    h(ds.Breadcrumb, { items: [{ label: w, href: "#" }, { label: w }] }),
    h(ds.Button, null, w),
    h(ds.Button, { variant: "danger" }, w),
    h(ds.Button, { variant: "search", kbdHint: "/" }, w),
    h(ds.Callout, { label: w }, w),
    h(ds.Card, { title: w, meta: w, href: "#", footer: w }, w),
    h(ds.CellGroup, { label: w }, h(ds.Cell, { label: w, note: w, value: w, href: "#" })),
    h(ds.Changelog, { entries: [{ date: "2026-01-01", what: w, ref: w }] }),
    h(ds.Checkbox, { label: w, help: w }),
    h(ds.CodeBlock, { filename: w, code: w }),
    h(ds.CvEntry, { role: w, company: w, location: w, start: "2020-01", end: "2021-02", description: w, highlights: [w] }),
    h(ds.Descriptions, { title: w, items: [{ term: w, value: w }] }),
    h(ds.Empty, null, w),
    h(ds.EntryGrid, { items: [{ label: w, href: "#", icon: "menu" }] }),
    h(ds.Field, { label: w, help: w, required: true }),
    h(ds.Figure, { label: w, caption: w }, w),
    h(ds.Footer, { name: w }, w),
    h(ds.Legend, { title: w, items: [{ name: w, value: w, color: "#777" }] }),
    h(ds.Link, { href: "#" }, w),
    h(ds.Navbar, { brand: "brand", links: [{ href: "#", label: w }] }),
    h(ds.Navbar, { brand: w, links: [{ href: "#", label: "a" }] }),
    h(ds.Plate, { corner: w, cornerRight: w, scale: w }, w),
    h(ds.Progress, { label: w, value: 3, max: 10 }),
    h(ds.ProjectCard, { title: w, description: w, tags: [w], status: "active", href: "#" }),
    h(ds.Quote, { cite: w }, w),
    h(ds.RadioGroup, { legend: w, name: "r", options: [{ value: "a", label: w }] }),
    h(ds.Result, { kind: "ok", code: w, title: w }, w),
    h(ds.Rows, { variant: "ledger" }, h(ds.Row, { title: w, blurb: w, meta: "m", date: "2026", href: "#" })),
    h(ds.SectionHead, { number: "01" }, w),
    h(ds.Segmented, { label: "s", value: "a", options: [{ value: "a", label: w }, "day", "week"] }),
    h(ds.StatusBadge, { status: "active" }, w),
    h(ds.Select, { label: w, options: [{ value: "a", label: w }] }),
    h(ds.SkillMatrix, { groups: [{ label: w, items: [w] }] }),
    h(ds.Slider, { label: w }),
    h(ds.Steps, { steps: [{ title: w, note: w }, w], current: 1 }),
    h(ds.Steps, { orientation: "horizontal", steps: [w, w, w, w], current: 1 }),
    h(ds.Switch, { label: w, help: w }),
    h(ds.Table, { caption: w, columns: [{ key: "a", label: w }, { key: "b", label: w }], rows: [{ a: w, b: w }] }),
    h(ds.Tag, null, w),
    h(ds.Terminal, { title: w }, h(ds.TerminalLine, { cwd: w, cmd: w }, w)),
    h(ds.Toast, { onDismiss: noop, action: { label: "Undo", onClick: noop } }, w),
    h(ds.Toast, { onDismiss: noop, action: { label: w, onClick: noop } }, "Saved"),
  ];
  return h("div", { style: { padding: "0 16px" } }, list.map((el, i) => h("div", { key: i, "data-n": i }, el)));
};

test("no component widens a 320px page with a long word", { width: 320 }, async (p) => {
  await p.mount(long);
  const wide = await p.eval(() => {
    const max = document.documentElement.clientWidth;
    const out = [];
    for (const box of document.querySelectorAll("[data-n]"))
      for (const el of box.querySelectorAll("*")) {
        if (el.closest(".ds-sr-only, pre, .ds-table-scroll, .ds-tabs__list, thead")) continue;
        const r = el.getBoundingClientRect();
        if (r.right > max + 0.5 && r.width > 1) {
          out.push(`${el.className || el.tagName} ends at ${Math.round(r.right)}`);
          break;
        }
      }
    // Text that runs out of its box is no element: show one component at a time and ask the page.
    const all = [...document.querySelectorAll("[data-n]")];
    for (const box of all) box.hidden = true;
    for (const box of all) {
      box.hidden = false;
      const width = document.documentElement.scrollWidth;
      const name = box.firstElementChild?.className;
      if (width > max) out.push(`${name} makes the page ${width}px wide`);
      box.hidden = true;
    }
    return out.join("\n");
  });
  equal(wide, "", "past the edge");
});

test("hand-written buttons and tags keep a long word inside and look like the component", { width: 320 }, async (p) => {
  await p.mount((h, ds, _React, word = "a1b2".repeat(16)) => h("div", { style: { padding: "0 16px" } },
    h("div", null,
      ["primary", "ghost", "danger", "link"].map((v) => h("div", { key: v }, h("button", { className: `ds-btn ds-btn--${v}` }, word))),
      h("span", { className: "ds-tag" }, word),
      h("a", { className: "ds-tag", href: "#" }, word)),
    h("p", null, h("button", { className: "ds-btn ds-btn--ghost" }, "Save"), h(ds.Button, null, "Save")),
    h("p", null, h("a", { className: "ds-btn ds-btn--ghost", href: "#" }, "Save"), h(ds.Button, null, "Save")),
    h("p", null, h("a", { className: "ds-tag", href: "#" }, "nix"), h(ds.Tag, { href: "#" }, "nix"))));
  const width = await p.eval(() => document.documentElement.scrollWidth);
  assert(width <= 320, `the page is ${width}px wide`);
  const apart = await p.eval(() =>
    [...document.querySelectorAll("p")].flatMap((row) => {
      const [bare, made] = [...row.children].map((el) => {
        const text = document.createRange();
        // The text node, not its span: a span as a flex item reports its line box.
        text.selectNodeContents((el.querySelector(".ds-box-text") ?? el).firstChild);
        const [a, b] = [el.getBoundingClientRect(), text.getBoundingClientRect()];
        return [a.width, a.height, a.top, b.top - a.top, b.left - a.left].map(Math.round).join(" ");
      });
      return bare === made ? [] : [`${row.firstElementChild.className}: ${bare} against ${made}`];
    }).join("\n"));
  equal(apart, "", "hand-written markup differs");
});

test("touch: small controls take the touch box and stay 8px apart, also when compact", { coarse: true, width: 390 }, async (p) => {
  await p.mount((h, ds) => h("div", { "data-density": "compact" },
    h(ds.Pagination, { page: 2, pageCount: 3 }),
    h(ds.Toast, { onDismiss: () => {}, action: { label: "Undo", onClick: () => {} } }, "Saved")));
  for (const s of [".ds-toast__action", ".ds-toast__dismiss", ".ds-pager a"]) {
    const b = await p.box(s);
    assert(b.width >= 44 && b.height >= 44, `${s} is ${b.width} by ${b.height}`);
  }
  const gap = await p.eval(() => {
    const [a, b] = [...document.querySelectorAll(".ds-pager > *")].map((x) => x.getBoundingClientRect());
    return b.left - a.right;
  });
  assert(gap >= 8, `the page links are ${gap}px apart`);
});

test("the default density gives the Toast action its 40px box", {}, async (p) => {
  await p.mount((h, ds) => h(ds.Toast, { action: { label: "Undo", onClick: () => {} } }, "Saved"));
  const b = await p.box(".ds-toast__action");
  assert(b.height >= 40, `${b.height}px high`);
});

test("an icon sized by a CSS length keeps the 1.5px stroke", {}, async (p) => {
  await p.mount((h, ds) => h("div", null, ["16px", "0.75rem", "1em", "40px"].map((size) => h(ds.Icon, { key: size, name: "close", size }))));
  const drawn = await p.eval(() => [...document.querySelectorAll("svg.ds-icon")].map((svg) => {
    const s = getComputedStyle(svg.firstElementChild);
    return `${svg.getBoundingClientRect().width} ${s.vectorEffect} ${parseFloat(s.strokeWidth).toFixed(2)}`;
  }).join(", "));
  equal(drawn, "16 non-scaling-stroke 1.50, 12 non-scaling-stroke 1.50, 18 non-scaling-stroke 1.50, 40 non-scaling-stroke 2.92", "strokes");
});

test("icons keep a stroke of at least 1.5px at every size the sheet gives them", {}, async (p) => {
  await p.mount((h, ds) => h("div", null,
    h(ds.Icon, { name: "check" }), h(ds.Mark, null), h(ds.Button, { variant: "danger" }, "Delete"),
    h(ds.StatusBadge, { status: "archived" }), h(ds.Alert, { title: "T", onDismiss: () => {} }, "b"),
    h(ds.Toast, { onDismiss: () => {} }, "t"), h(ds.Pagination, { page: 2, pageCount: 3 }),
    h(ds.Breadcrumb, { items: [{ label: "A", href: "#" }, { label: "B" }] }), h(ds.Steps, { steps: ["a", "b"], current: 1 }),
    h(ds.Link, { href: "https://example.org", external: true }, "x")));
  const thin = await p.eval(() =>
    [...document.querySelectorAll("svg.ds-icon, svg.ds-link__icon")].flatMap((svg) => {
      const shape = svg.firstElementChild;
      const s = getComputedStyle(shape);
      const scale = s.vectorEffect === "non-scaling-stroke" ? 1 : svg.getBoundingClientRect().width / 24;
      const w = parseFloat(s.strokeWidth) * scale;
      return w < 1.49 ? [`${svg.parentElement.className}: ${w}`] : [];
    }).join("; "));
  equal(thin, "", "thin icons");
});

test("right to left: the Switch thumb, the Slider fill and the pager arrows turn round", {}, async (p) => {
  await p.mount((h, ds) => h("div", { dir: "rtl" },
    h(ds.Switch, { label: "s", defaultChecked: true }), h(ds.Pagination, { page: 2, pageCount: 3 })));
  const [prev, next] = await p.eval(() =>
    [...document.querySelectorAll(".ds-pager__arrow .ds-icon")].map((x) => getComputedStyle(x).transform));
  equal(prev, "none", "previous arrow");
  equal(next, "matrix(-1, 0, 0, 1, 0, 0)", "next arrow");
  const x = await p.eval(() => new DOMMatrix(getComputedStyle(document.querySelector(".ds-switch__track"), "::before").transform).e);
  assert(x < 0, `the thumb moves by ${x}px`);
});

test("forced colours: marks, fills and current rows stay visible", { forced: true }, async (p) => {
  await p.mount((h, ds) => h("div", null,
    h(ds.Checkbox, { label: "c", defaultChecked: true }), h(ds.Progress, { label: "p", value: 5, max: 10 }),
    h(ds.BarChart, { data: [{ label: "a", value: 3 }] }), h(ds.Cell, { label: "k", value: "v", href: "#", selected: true }),
    h(ds.Cell, { label: "k", value: "v", href: "#" }),
    h(ds.Changelog, { entries: [{ date: "2026", what: "w" }] })));
  const bg = await p.eval(() => getComputedStyle(document.body).backgroundColor);
  for (const [s, ps] of [[".ds-check__input", "::before"], [".ds-progress__fill"], [".ds-barchart__fill"], [".ds-log__node"]])
    assert((await p.style(s, "background-color", ps)) !== bg, `${s} has the colour of the page`);
  equal(await p.style(".ds-cell.is-selected", "border-inline-start-width"), "3px", "marker of the current row");
  const [a, b] = await p.eval(() => [...document.querySelectorAll(".ds-cell__key")].map((x) => x.getBoundingClientRect().left));
  near(a, b, "the current row's text start", 0.1);
});

test("BarChart: a negative bar ends where a positive one starts", {}, async (p) => {
  await p.mount((h, ds) => h(ds.BarChart, { data: [{ label: "a", value: 6 }, { label: "b", value: -3 }] }));
  const [a, b] = await p.eval(() =>
    [...document.querySelectorAll(".ds-barchart__fill")].map((x) => [x.getBoundingClientRect().left, x.getBoundingClientRect().right]));
  near(b[1], a[0], "the zero line");
});

test("print: nothing that floats over the page is printed", {}, async (p) => {
  await p.mount((h, ds) => h("div", null, h(ds.Rail, { items: [{ id: "a", label: "A" }] }),
    h(ds.ToastStack, null, h(ds.Toast, null, "t"))));
  await p.send("Emulation.setEmulatedMedia", { media: "print" });
  equal(await p.style(".ds-rail", "display"), "none", "Rail");
  equal(await p.style(".ds-toast-stack", "display"), "none", "ToastStack");
});

test("the caret stops blinking within five seconds", { motion: true }, async (p) => {
  await p.mount((h) => h("span", { className: "ds-caret", "aria-hidden": true }));
  const s = await p.eval(() => document.getAnimations()[0].effect.getComputedTiming().activeDuration / 1000);
  assert(s <= 5, `it blinks for ${s}s`);
});

test("Sidenote: in one text block of a Reading, a long note leaves no gap under its paragraph", { width: 1400, height: 800 }, async (p) => {
  await p.mount((h, ds, R) => {
    const note = "A long note that needs many more lines than the paragraph that holds it. ".repeat(4);
    return h(ds.Reading, null, h("div", null,
    h("p", { id: "a" }, "Short.", h(ds.Sidenote, { number: 1 }, note)),
    h("p", { id: "b" }, "Next.", h(ds.Sidenote, { number: 2 }, note))));
  });
  const [a, b] = [await p.box("#a"), await p.box("#b")];
  const [one, two] = [await p.box("#a .ds-sidenote"), await p.box("#b .ds-sidenote")];
  assert(a.height < 60, `the paragraph is ${a.height}px high`);
  assert(one.left >= a.right && one.height > a.height, "the note is not in the margin");
  assert(two.top >= one.bottom && b.top < one.bottom, "the notes overlap or the text waits for them");
});

test("a narrow Toast keeps its action and close button at the end of its box, off the text", { width: 480 }, async (p) => {
  await p.mount((h, ds) => h("div", null, [272, 300, 330, 350, 380, 440].flatMap((inlineSize) =>
    ["done", "deprecation notice"].map((k) =>
      h(ds.Toast, { key: k + inlineSize, style: { inlineSize }, kindLabel: k, onDismiss: () => {},
        action: { label: "Undo", onClick: () => {} } }, "The v1 endpoint is retired on 1 March.")))));
  const faults = await p.eval(() => [...document.querySelectorAll(".ds-toast")].flatMap((toast) => {
    const box = toast.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(toast.querySelector(".ds-toast__body"));
    const text = [...range.getClientRects()];
    const close = toast.querySelector(".ds-toast__dismiss").getBoundingClientRect();
    if (box.right - close.right > 16) return [`the close button is ${box.right - close.right}px from the end`];
    return [...toast.querySelectorAll("button")].flatMap((b) => {
      const r = b.getBoundingClientRect();
      // The transparent touch area of the action may pass the edge by a few pixels.
      const out = r.right > box.right || r.bottom > box.bottom + 4 || r.top < box.top - 4;
      const hit = text.some((t) =>
        t.left < r.right && r.left < t.right && t.top < r.bottom - 1 && r.top + 1 < t.bottom);
      return [...(out ? [`${b.className} leaves the box`] : []), ...(hit ? [`${b.className} covers the text`] : [])];
    });
  }).join("; "));
  equal(faults, "", "buttons");
});

test("an error reads glyph, error, code; a quote and a phone Sidenote have no side stripe", { width: 390 }, async (p) => {
  await p.mount((h, ds) => h("div", null,
    h(ds.Toast, { kind: "err" }, "E13: upload failed"), h(ds.Alert, { kind: "err" }, "E13: upload failed"),
    h(ds.Result, { kind: "err", code: "E13", title: "Upload failed" }),
    h("blockquote", null, "q"), h(ds.Quote, null, "q"), h(ds.Sidenote, { number: 1 }, "n")));
  const lines = await p.eval(() => [".ds-toast", ".ds-alert", ".ds-result__label"].map((s) =>
    document.querySelector(s).innerText.replace(/\s+/g, " ").trim()).join("|"));
  equal(lines, "error E13: upload failed|error E13: upload failed|error E13", "error lines");
  const edges = await p.eval(() => ["blockquote:not([class])", ".ds-quote", ".ds-sidenote"].map((s) => {
    const c = getComputedStyle(document.querySelector(s));
    return [c.borderLeftWidth, c.borderTopWidth].join();
  }).join("|"));
  equal(edges, "0px,0px|0px,0px|0px,1px", "left and top edges");
});

// design(7), Controls and the bevel: everything clickable is raised or underlined.
for (const width of [1200, 390])
  test(`every clickable is raised or underlined at ${width}px`, { width, height: 900 }, async (p) => {
    await p.mount((h, ds) => {
      const to = { href: "#x" };
      const links = [{ ...to, label: "A", current: true }, { href: "#y", label: "B" }];
      const items = [{ id: "a", label: "A", ...to, current: true }, { id: "b", label: "B", href: "#y" }];
      return h("div", null,
        h("form", null, h("button", null, "b"), h("a", to, "a"), h("details", null, h("summary", null, "s"))),
        h(ds.Navbar, { brand: h("a", to, "home"), links }), h(ds.Navbar, { brand: "b", variant: "columns", links }),
        h(ds.IndexButton, null), h(ds.Rail, { items, activeId: "a" }), h(ds.Breadcrumb, { items: [links[0], { label: "B" }] }),
        h(ds.Tabs, { tabs: [{ id: "a", label: "A", panel: "a" }, { id: "b", label: "B", panel: "b" }] }),
        h(ds.Segmented, { label: "s", options: ["a", "b"], value: "a" }), h(ds.Pagination, { page: 2, pageCount: 9 }),
        h(ds.Accordion, { items: [{ title: "T", content: "c", open: true }, { title: "U", content: "c" }] }),
        h(ds.Card, { title: "T", ...to }), h(ds.ProjectCard, { name: "P", ...to }), h(ds.Cell, { label: "l", ...to }),
        h(ds.Cell, { label: "l", onClick: () => 0 }), h(ds.EntryGrid, { items: [{ label: "e", ...to }] }),
        h(ds.Rows, null, h(ds.Row, { title: "r", ...to })), h(ds.TagList, { tags: ["t"], hrefFor: () => "#t" }),
        h(ds.CvEntry, { role: "r", company: "c", href: "#c", start: "2020" }), h(ds.Link, to, "l"),
        h(ds.Alert, { kind: "warn", onDismiss: () => 0 }, "x"),
        h(ds.Toast, { onDismiss: () => 0, action: { label: "Undo", onClick: () => 0 } }, "x"),
        h(ds.SidenoteRef, to, "1"), h(ds.Button, null, "g"), h(ds.Button, { variant: "link" }, "l"),
        h("div", { className: "ds-menu" }, h("button", { className: "ds-menu__item" }, h("span", { className: "ds-menu__label" }, "m"))),
        h(ds.Drawer, { open: true, title: "d" }, "b"));
    });
    const flat = await p.eval(() => {
      const raised = (el, pseudo) => {
        const c = getComputedStyle(el, pseudo);
        const sides = [c.borderTopColor, c.borderRightColor];
        const drawn = pseudo ? c.content !== "none" && c.content !== "normal" : true;
        return drawn && parseFloat(c.borderTopWidth) >= 2 && c.borderTopStyle === "solid" && !sides.includes("rgba(0, 0, 0, 0)");
      };
      const lined = (el) => [el, ...el.querySelectorAll("*")].some((n) =>
        getComputedStyle(n).textDecorationLine.includes("underline") && getComputedStyle(n).opacity !== "0");
      return [...document.querySelectorAll("a[href], button, summary")]
        .filter((el) => el.checkVisibility() && !el.disabled)
        .filter((el) => !raised(el) && !raised(el, "::before") && !raised(el, "::after") && !lined(el))
        .map((el) => el.className || el.outerHTML.slice(0, 60));
    });
    equal(flat.join(" | "), "", "flat and clickable");
  });

test("the help line of a Checkbox and a Switch starts under the label", {}, async (p) => {
  await p.mount((h, ds) => h("div", null,
    h(ds.Checkbox, { label: "l", help: "h" }), h(ds.Switch, { label: "l", help: "h" })));
  const gaps = await p.eval(() => [...document.querySelectorAll(".ds-check")].map((box) => {
    const x = (sel) => {
      const range = document.createRange();
      range.selectNodeContents(box.querySelector(sel));
      return range.getBoundingClientRect().left;
    };
    return Math.round(Math.abs(x(".ds-check__label") - x(".ds-check__help")));
  }).join());
  equal(gaps, "0,0", "label to help, px");
});

test("Figure: a cited part dims the shapes of the others, never their words", {}, async (p) => {
  await p.mount((h) => h("figure", { className: "ds-figure has-ref" }, h("svg", null,
    h("g", { "data-part": "a" }, h("rect", { id: "shape", width: 9, height: 9 }), h("g", null, h("text", { id: "word" }, "a"))),
    h("g", { "data-part": "b", className: "is-ref" }, h("rect", { id: "cited", width: 9, height: 9 })),
    h("path", { id: "bare", "data-part": "c", d: "M0 0h9" }),
    h("text", { id: "label", "data-part": "d" }, "d"))));
  // Opacity multiplies down the tree, so a dimmed group dims every word in it.
  const seen = (id) => p.eval((i) => {
    let o = 1;
    for (let e = document.getElementById(i); e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    return o;
  }, id);
  for (const id of ["word", "label", "cited"]) equal(await seen(id), 1, `opacity of ${id}`);
  for (const id of ["shape", "bare"]) assert((await seen(id)) < 1, `${id} does not dim`);
});
