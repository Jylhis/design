// The registry and assertions of the browser tests. test(name, opts, fn): opts are the page's
// width, height, coarse (touch), forced (forced colours) and motion (default reduced).
export const tests = [];
export const test = (name, opts, fn) => tests.push({ name, opts, fn });

export function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
export function equal(got, want, msg) {
  if (got !== want)
    throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}
export function near(got, want, msg, slack = 1) {
  if (!(Math.abs(got - want) <= slack)) throw new Error(`${msg}: got ${got}, want about ${want}`);
}
