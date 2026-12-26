// Drives one headless Chrome over the DevTools protocol, with nothing but Bun: a process, a
// WebSocket and a page object. Used by scripts/test-browser.mjs only.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const NAMES = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome"];

// $CHROME wins; a CHROME that does not exist is an error of the caller, not a reason to skip.
export function findChrome() {
  const asked = process.env.CHROME;
  if (asked) {
    const path = Bun.which(asked) ?? (existsSync(asked) ? asked : null);
    if (!path) throw new Error(`CHROME is "${asked}", which does not exist`);
    return path;
  }
  for (const n of NAMES) if (Bun.which(n)) return Bun.which(n);
  return null;
}

const KEYS = {
  Tab: 9, Enter: 13, Escape: 27, " ": 32, End: 35, Home: 36,
  ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40,
};
const TEXT = { Enter: "\r", " ": " " };

class Page {
  constructor(send) {
    this.send = send;
  }
  // Runs a function in the page and returns its JSON value. Arguments must be JSON too.
  async eval(fn, ...args) {
    const expression = `(${fn})(${args.map((a) => JSON.stringify(a)).join(",")})`;
    const r = await this.send("Runtime.evaluate", {
      expression, awaitPromise: true, returnByValue: true, userGesture: true,
    });
    if (r.exceptionDetails) {
      const d = r.exceptionDetails;
      throw new Error(`in the page: ${d.exception?.description ?? d.text}`);
    }
    return r.result.value;
  }
  // Two frames: React has committed, effects have run and layout is current.
  frames() {
    return this.eval(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
  // Renders the element that `view(h, ds, React, ...args)` returns.
  async mount(view, ...args) {
    await this.eval(`(...args) => mount(${view}, args)`, ...args);
    await this.frames();
  }
  box(sel) {
    return this.eval((s) => {
      const el = document.querySelector(s);
      if (!el) throw new Error(`no element ${s}`);
      const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    }, sel);
  }
  style(sel, prop, pseudo) {
    return this.eval(
      (s, p, ps) => getComputedStyle(document.querySelector(s), ps ?? undefined).getPropertyValue(p),
      sel, prop, pseudo ?? null,
    );
  }
  // What has focus: its data-t name, else its class, else its tag.
  focused() {
    return this.eval(() => {
      const el = document.activeElement;
      return el?.dataset?.t ?? (el?.className || el?.tagName || "none");
    });
  }
  async key(key, { shift = false, alt = false, ctrl = false } = {}) {
    const code = KEYS[key] ?? key.toUpperCase().charCodeAt(0);
    const modifiers = (alt ? 1 : 0) | (ctrl ? 2 : 0) | (shift ? 8 : 0);
    const base = { key, code: KEYS[key] ? key : `Key${key.toUpperCase()}`, modifiers,
      windowsVirtualKeyCode: code };
    const text = alt || ctrl ? undefined : (TEXT[key] ?? (key.length === 1 ? key : undefined));
    await this.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", text, ...base });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
    await this.frames();
  }
  async mouse(type, x, y) {
    const pressed = type === "mousePressed" || type === "mouseReleased";
    await this.send("Input.dispatchMouseEvent", {
      type, x, y, button: pressed ? "left" : "none", clickCount: pressed ? 1 : 0,
    });
  }
  async hover(sel) {
    const b = await this.box(sel);
    await this.mouse("mouseMoved", (b.left + b.right) / 2, (b.top + b.bottom) / 2);
    await this.frames();
  }
  async click(sel) {
    await this.hover(sel);
    const b = await this.box(sel);
    const at = [(b.left + b.right) / 2, (b.top + b.bottom) / 2];
    await this.mouse("mousePressed", ...at);
    await this.mouse("mouseReleased", ...at);
    await this.frames();
  }
  async wheel(sel, deltaY) {
    const b = await this.box(sel);
    await this.send("Input.dispatchMouseEvent", {
      type: "mouseWheel", x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2, deltaX: 0, deltaY,
    });
    await this.frames();
  }
}

// Starts Chrome on a profile below `dir`. `open(url, opts)` gives a fresh page.
export async function launch(chrome, dir) {
  const profile = join(dir, "profile");
  const child = spawn(chrome, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", "--hide-scrollbars=false",
    "--force-prefers-reduced-motion", "--allow-file-access-from-files", "--no-proxy-server",
    "--disable-background-networking", "--remote-debugging-port=0", `--user-data-dir=${profile}`,
    "about:blank",
  ], { stdio: "ignore" });
  const portFile = join(profile, "DevToolsActivePort");
  let exited = null;
  child.on("exit", (code) => (exited = code ?? "a signal"));
  for (let i = 0; !existsSync(portFile) || !readFileSync(portFile, "utf8").includes("\n"); i++) {
    if (exited !== null) throw new Error(`${chrome} ended at start with ${exited}`);
    if (i > 300) throw new Error(`${chrome} opened no DevTools port in 30 s`);
    await Bun.sleep(100);
  }
  const [port, path] = readFileSync(portFile, "utf8").trim().split("\n");
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((ok, no) => {
    ws.onopen = ok;
    ws.onerror = () => no(new Error("the DevTools socket did not open"));
  });
  let id = 0;
  const waiting = new Map();
  const listeners = new Set();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (!m.id) return listeners.forEach((f) => f(m));
    const { ok, no, method } = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) no(new Error(`${method}: ${m.error.message}`));
    else ok(m.result);
  };
  const call = (method, params = {}, sessionId) =>
    new Promise((ok, no) => {
      waiting.set(++id, { ok, no, method });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

  return {
    async open(url, { width = 1024, height = 768, coarse = false, forced = false, motion = false } = {}) {
      const { targetId } = await call("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await call("Target.attachToTarget", { targetId, flatten: true });
      const send = (method, params) => call(method, params, sessionId);
      const page = new Page(send);
      const errors = [];
      const listen = (m) => {
        if (m.sessionId !== sessionId) return;
        if (m.method === "Runtime.exceptionThrown") {
          const d = m.params.exceptionDetails;
          errors.push(d.exception?.description ?? d.text);
        } else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
          errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
        }
      };
      listeners.add(listen);
      await send("Page.enable");
      await send("Runtime.enable");
      await send("Emulation.setFocusEmulationEnabled", { enabled: true });
      await send("Emulation.setDeviceMetricsOverride", {
        width, height, deviceScaleFactor: 1, mobile: false,
      });
      await send("Emulation.setTouchEmulationEnabled", { enabled: coarse });
      await send("Emulation.setEmulatedMedia", {
        features: [
          { name: "prefers-reduced-motion", value: motion ? "no-preference" : "reduce" },
          { name: "forced-colors", value: forced ? "active" : "none" },
        ],
      });
      const loaded = new Promise((ok) => {
        const f = (m) => {
          if (m.sessionId !== sessionId || m.method !== "Page.loadEventFired") return;
          listeners.delete(f);
          ok();
        };
        listeners.add(f);
      });
      await send("Page.navigate", { url });
      await loaded;
      await page.eval(() => document.fonts.ready.then(() => true));
      page.errors = errors;
      page.close = async () => {
        listeners.delete(listen);
        await call("Target.closeTarget", { targetId });
      };
      return page;
    },
    async close() {
      const gone = new Promise((ok) => child.on("exit", ok));
      await call("Browser.close").catch(() => {});
      ws.close();
      if (exited === null) await gone;
      rmSync(profile, { recursive: true, force: true });
    },
  };
}
