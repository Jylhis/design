// Dialogs, popovers, tooltips and toasts: position, focus, scrolling and clipping.
import { assert, equal, near, test } from "./harness.mjs";

const active = (p) => p.eval(() => document.activeElement?.dataset?.t ?? document.activeElement?.tagName);

// A box that is cut by an ancestor that scrolls or hides overflow, or by the window.
const ringCut = (p, sel) =>
  p.eval((s) => {
    const el = document.querySelector(s);
    el.focus({ focusVisible: true });
    const cs = getComputedStyle(el);
    const room = parseFloat(cs.outlineWidth) + parseFloat(cs.outlineOffset);
    const b = el.getBoundingClientRect();
    for (let a = el.parentElement; a; a = a.parentElement) {
      if (getComputedStyle(a).overflowX === "visible") continue;
      const c = a.getBoundingClientRect();
      if (b.left - room < c.left - 0.5 || b.right + room > c.right + 0.5) return a.className;
      if (b.top - room < c.top - 0.5) return `${a.className} (top)`;
    }
    return "";
  }, sel);

test("Modal: centred also as the only child of its parent", {}, async (p) => {
  await p.mount((h, ds) => h(ds.Modal, { open: true, title: "One" }, "Body"));
  const b = await p.box("dialog");
  // The page keeps the gutter of its scrollbar, 15px, while the dialog locks its scroll.
  near(b.left, 1024 - b.right, "side gutters", 16);
  near(b.top, 768 - b.bottom, "top and bottom gutters");
});

test("a bare dialog is centred as the last child", {}, async (p) => {
  await p.mount((h) => h("dialog", null, "Body"));
  await p.eval(() => document.querySelector("dialog").showModal());
  const b = await p.box("dialog");
  near(b.top, 768 - b.bottom, "top and bottom gutters");
});

for (const name of ["Modal", "Drawer"])
  test(`${name}: at 320 by 256, the 400% zoom window, every control can be reached`, { width: 320, height: 256 }, async (p) => {
    await p.mount((h, ds, _R, n) => h(ds[n], {
      open: true, title: "A title of two lines at least",
      actions: [h("button", { key: 1, className: "ds-btn ds-btn--ghost", "data-t": "act" }, "Cancel")],
    }, h("p", null, "text ".repeat(120)), h("input", { "data-t": "in" })), name);
    const first = await p.focused();
    assert(!/panel|body/.test(first), `the opening focus is on a scroll box: ${first}`);
    for (const t of ["in", "act"]) {
      const inside = await p.eval((s) => {
        const el = document.querySelector(s);
        el.scrollIntoView({ block: "nearest" });
        const b = el.getBoundingClientRect();
        const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return hit === el;
      }, `[data-t=${t}]`);
      assert(inside, `"${t}" cannot be scrolled into view`);
    }
    const body = await p.eval(() => {
      const s = getComputedStyle(document.querySelector(".ds-modal__body, .ds-drawer__body"));
      return s.overflowY;
    });
    equal(body, "visible", "the body is a second scroll box");
  });

for (const name of ["Modal", "Drawer"])
  test(`${name}: the scrolling body does not cut the focus ring of a field`, {}, async (p) => {
    await p.mount((h, ds, _R, n) => h(ds[n], { open: true, title: "T" }, h(ds.Field, { label: "Name" })), name);
    equal(await ringCut(p, "input"), "", "ring cut by");
  });

test("Modal: phone actions follow the document order", { width: 360 }, async (p) => {
  await p.mount((h, ds) => h(ds.Modal, { open: true, title: "Delete", destructive: true, actions: [
    h(ds.Button, { key: 1, "data-t": "cancel" }, "Cancel"),
    h(ds.Button, { key: 2, variant: "danger", "data-t": "go" }, "Delete"),
  ] }, "Body"));
  const [a, b] = [await p.box("[data-t=cancel]"), await p.box("[data-t=go]")];
  assert(a.bottom <= b.top, "the confirming action is not under Cancel");
  equal(await active(p), "cancel", "first focus of a destructive Modal");
});

test("Modal: opened from a Popover, focus returns to the popover's trigger", {}, async (p) => {
  await p.mount((h, ds, R) => {
    const [open, setOpen] = R.useState(false);
    return h("div", null,
      h(ds.Popover, { trigger: "more", label: "More", triggerProps: { "data-t": "trigger" } }, (close) =>
        h("button", { "data-t": "ask", onClick: () => { close(); setOpen(true); } }, "ask")),
      h(ds.Modal, { open, onClose: () => setOpen(false), title: "Sure" }, "Body"));
  });
  await p.click("[data-t=trigger]");
  await p.click("[data-t=ask]");
  assert(await p.eval(() => document.querySelector("dialog").open), "the Modal did not open");
  await p.key("Escape");
  equal(await active(p), "trigger", "focus after the Modal closed");
});

for (const name of ["Modal", "Drawer", "IndexPanel"])
  for (const how of ["Escape", "a button"])
    test(`${name}: opened from a Popover without close(), closed with ${how}, focus returns to the trigger`, {}, async (p) => {
      await p.mount((h, ds, R, n) => {
        const [open, setOpen] = R.useState(false);
        return h("div", null,
          h(ds.Popover, { trigger: "more", label: "More", triggerProps: { "data-t": "trigger" } },
            h("button", { "data-t": "ask", onClick: () => setOpen(true) }, "ask")),
          h(ds[n], { open, onClose: () => setOpen(false), title: "Sure", items: [{ href: "#a", title: "a" }] }, "Body"));
      }, name);
      await p.click("[data-t=trigger]");
      await p.click("[data-t=ask]");
      assert(await p.eval(() => document.querySelector("dialog").open), `the ${name} did not open`);
      if (how === "Escape") await p.key("Escape");
      else await p.click("dialog button");
      await p.eval(() => new Promise((r) => setTimeout(r, 100)));
      equal(await active(p), "trigger", `focus after the ${name} closed`);
    });

const tall = (h, ds) => h("div", null,
  h(ds.Popover, { trigger: "open", label: "List", triggerProps: { "data-t": "trigger" } },
    h("div", { style: { height: "3000px" } }, h("button", { "data-t": "in" }, "in"))),
  h("button", { "data-t": "after" }, "after"));

test("Popover: scrolling inside the panel keeps its position", {}, async (p) => {
  await p.mount(tall);
  await p.click("[data-t=trigger]");
  const at = await p.eval(async () => {
    const el = document.querySelector(".ds-popover");
    el.scrollTop = 400;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return el.scrollTop;
  });
  equal(at, 400, "scroll position");
});

test("Popover: Tab leaves it, and it closes", {}, async (p) => {
  await p.mount(tall);
  await p.click("[data-t=trigger]");
  await p.key("Tab");
  equal(await active(p), "in", "the first Tab");
  await p.key("Tab");
  equal(await active(p), "after", "the second Tab");
  assert(!(await p.eval(() => document.querySelector(".ds-popover").matches(":popover-open"))), "still open");
});

test("Popover: extends from its trigger, and the open panel cuts no shadow", { motion: true }, async (p) => {
  await p.mount(tall);
  const first = await p.eval(async () => {
    document.querySelector("[data-t=trigger]").click();
    const el = document.querySelector(".ds-popover");
    while (!("open" in el.dataset)) await new Promise(requestAnimationFrame);
    return el.getAnimations().map((a) => a.transitionProperty).sort().join();
  });
  equal(first, "clip-path,transform", "running transitions");
  await p.eval(() => Promise.all(document.querySelector(".ds-popover").getAnimations().map((a) => a.finished)).then(() => 0));
  equal(await p.style(".ds-popover", "transform"), "none", "final transform");
  equal(await p.style(".ds-popover", "clip-path"), "inset(-48px)", "final clip");
});

test("Tabs: the list does not cut the ring of a tab and has no vertical scroll", {}, async (p) => {
  await p.mount((h, ds) => h(ds.Tabs, { tabs: [{ id: "a", label: "A", panel: "a" }, { id: "b", label: "B", panel: "b" }] }));
  equal(await ringCut(p, "[role=tab]"), "", "ring cut by");
  const extra = await p.eval(() => {
    const l = document.querySelector("[role=tablist]");
    return l.scrollHeight - l.clientHeight;
  });
  equal(extra, 0, "vertical scroll of the list");
});

test("Tooltip: not cut by a Modal, inside the window, hoverable", { width: 360, height: 600 }, async (p) => {
  await p.mount((h, ds) => h(ds.Modal, { open: true, title: "T" },
    h(ds.Tooltip, { content: "A long tip that repeats the name of its trigger" }, h("button", { "data-t": "b" }, "?"))));
  const wide = await p.eval(() => document.documentElement.scrollWidth);
  assert(wide <= 360, `the hidden bubble widens the page to ${wide}px`);
  await p.eval(() => document.querySelector("[data-t=b]").focus());
  await p.frames();
  const b = await p.box(".ds-tip__bubble");
  assert(b.left >= 0 && b.right <= 360 && b.top >= 0 && b.height > 0, `bubble at ${JSON.stringify(b)}`);
  const hit = await p.eval((x, y) => document.elementFromPoint(x, y)?.className, b.left + 5, b.top + b.height / 2);
  assert(String(hit).includes("ds-tip__bubble"), `the bubble is covered by ${hit}`);
  await p.key("Escape");
  equal(await p.style(".ds-tip__bubble", "display"), "none", "display after Escape");
  assert(await p.eval(() => document.querySelector("dialog").open), "Escape closed the Modal too");
});

test("Tooltip: the pointer can cross from the trigger to the bubble", {}, async (p) => {
  await p.mount((h, ds) => h("div", { style: { padding: "120px" } },
    h(ds.Tooltip, { content: "Copy" }, h("button", { "data-t": "b" }, "?"))));
  await p.hover("[data-t=b]");
  const [t, b] = [await p.box("[data-t=b]"), await p.box(".ds-tip__bubble")];
  for (let y = t.top; y >= b.top + 3; y -= 1) await p.mouse("mouseMoved", t.left + 6, y);
  await p.frames();
  equal(await p.style(".ds-tip__bubble", "display"), "block", "display under the pointer");
});

test("Tooltip: plain markup without the popover attribute shows on focus", {}, async (p) => {
  await p.mount((h) => h("div", { style: { padding: "120px" } }, ["ds-tip ds-tip--top", "ds-tip"].map((c) =>
    h("span", { className: c, key: c }, h("a", { href: "#" }, "term"), h("span", { className: "ds-tip__bubble" }, "Text")))));
  for (const [i, above] of [[1, true], [2, false]]) {
    const bubble = `.ds-tip:nth-child(${i}) .ds-tip__bubble`;
    equal(await p.style(bubble, "display"), "none", "display at rest");
    await p.eval((n) => document.querySelectorAll(".ds-tip a")[n].focus(), i - 1);
    await p.frames();
    const [t, b] = [await p.box(`.ds-tip:nth-child(${i}) a`), await p.box(bubble)];
    assert(b.height > 0 && (above ? b.bottom <= t.top : b.top >= t.bottom), `bubble ${JSON.stringify(b)}`);
  }
});

test("useIndexHotkey: the key does nothing while a Modal is open", {}, async (p) => {
  await p.mount((h, ds, R) => {
    const [n, setN] = R.useState(0);
    ds.useIndexHotkey(() => setN((x) => x + 1));
    return h("div", null, h("output", null, n), h(ds.Modal, { open: true, title: "T" }, "Body"));
  });
  await p.key("i");
  equal(await p.eval(() => document.querySelector("output").textContent), "0", "calls behind the Modal");
});

test("IndexPanel: focus returns to its button after Escape", {}, async (p) => {
  await p.mount((h, ds, R) => {
    const [open, setOpen] = R.useState(false);
    return h("div", null,
      h(ds.IndexButton, { open, onClick: () => setOpen(true), "data-t": "btn" }),
      h(ds.IndexPanel, { open, onClose: () => setOpen(false), items: [{ href: "#a", title: "A" }] }));
  });
  await p.click("[data-t=btn]");
  assert((await p.focused()).includes("ds-index__row"), "focus is not on a row");
  await p.key("Escape");
  equal(await active(p), "btn", "focus after Escape");
});

const toasts = (h, ds, R, n) => {
  const [ids, setIds] = R.useState(Array.from({ length: n }, (_, i) => i));
  globalThis.addToast = () => setIds((x) => [...x, x.length]);
  return h(ds.ToastStack, null, ids.map((i) =>
    h(ds.Toast, { key: i, onDismiss: () => setIds((x) => x.filter((y) => y !== i)), "data-n": i }, `Toast ${i}`)));
};

test("ToastStack: taller than the window, it scrolls and shows the newest", { height: 300 }, async (p) => {
  await p.mount(toasts, 12);
  const s = await p.box(".ds-toast-stack");
  assert(s.top >= 0 && s.bottom <= 300, `the stack runs from ${s.top} to ${s.bottom}`);
  const last = await p.box('[data-n="11"]');
  assert(last.top >= 0 && last.bottom <= 300, "the newest toast is out of view");
});

test("ToastStack: dismissing a toast moves focus to the next one", {}, async (p) => {
  await p.mount(toasts, 3);
  await p.eval(() => document.querySelector('[data-n="1"] .ds-toast__dismiss').focus());
  await p.key("Enter");
  assert(await p.eval(() => document.activeElement.closest(".ds-toast") !== null), "focus fell to the page");
});

test("ToastStack: only an added toast has an entry", { motion: true }, async (p) => {
  await p.mount(toasts, 2);
  await p.eval(() => Promise.all(document.getAnimations().map((a) => a.finished)).then(() => 0));
  const moving = await p.eval(async () => {
    globalThis.addToast();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return [...new Set(document.getAnimations().map((a) => a.effect.target.dataset.n))].join();
  });
  equal(moving, "2", "toasts that move");
});

test("Alert: dismissing it does not lose the focus", {}, async (p) => {
  await p.mount((h, ds, R) => {
    const [on, setOn] = R.useState(true);
    return h("div", null, h("a", { href: "#x", "data-t": "before" }, "x"),
      on ? h(ds.Alert, { title: "T", onDismiss: () => setOn(false) }, "Body") : null);
  });
  await p.eval(() => document.querySelector(".ds-alert__dismiss").focus());
  await p.key("Enter");
  assert((await active(p)) !== "BODY", "focus fell to the page");
});

test("ToastStack: an empty stack paints nothing", {}, async (p) => {
  await p.mount((h, ds) => h(ds.ToastStack, null));
  equal(await p.style(".ds-toast-stack", "box-shadow"), "none", "shadow");
  equal(await p.style(".ds-toast-stack", "background-color"), "rgba(0, 0, 0, 0)", "ground");
});

test("ToastStack: a toast in a wrapper takes presses, the room around it does not", {}, async (p) => {
  await p.mount((h, ds) => h(ds.ToastStack, null,
    h("div", { id: "wrap" }, h(ds.Toast, { onDismiss: () => {} }, "Saved"))));
  equal(await p.style("#wrap .ds-toast__dismiss", "pointer-events"), "auto", "button");
  equal(await p.style("#wrap", "pointer-events"), "none", "wrapper");
});
