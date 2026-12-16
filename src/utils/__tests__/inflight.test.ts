import { bindSessionUser, SessionEndedError } from "../../api/userApi";
import { createInflight } from "../inflight";

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

describe("createInflight", () => {
  it("returns the pending promise for a repeated key", async () => {
    const { run } = createInflight();
    const d = deferred<number>();
    const fn = jest.fn(() => d.promise);
    const a = run("k", fn);
    const b = run("k", fn);
    expect(fn).toHaveBeenCalledTimes(1);
    d.resolve(7);
    await expect(a).resolves.toBe(7);
    await expect(b).resolves.toBe(7);
  });

  it("runs independent keys separately", () => {
    const { run } = createInflight();
    const fn = jest.fn(() => new Promise<void>(() => {}));
    run("a", fn);
    run("b", fn);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("clears the key after rejection so a retry runs", async () => {
    const { run } = createInflight();
    const d = deferred();
    const first = run("k", () => d.promise);
    d.reject(new Error("boom"));
    await expect(first).rejects.toThrow("boom");
    const fn = jest.fn(() => Promise.resolve());
    await run("k", fn);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("shares a rejection with the repeated caller", async () => {
    const { run } = createInflight();
    const d = deferred();
    const a = run("k", () => d.promise);
    const b = run("k", () => Promise.resolve());
    d.reject(new Error("nope"));
    await expect(a).rejects.toThrow("nope");
    await expect(b).rejects.toThrow("nope");
  });

  it("dedupes a repeat of the same action", async () => {
    const { run } = createInflight();
    const d = deferred<string>();
    const fn = jest.fn(() => d.promise);
    const a = run("k", fn, "add");
    const b = run("k", fn, "add");
    expect(fn).toHaveBeenCalledTimes(1);
    d.resolve("added");
    await expect(Promise.all([a, b])).resolves.toEqual(["added", "added"]);
  });

  it("runs a different action after the pending one, with its own outcome", async () => {
    const { run } = createInflight();
    const add = deferred<string>();
    const remove = jest.fn(async () => "removed");
    const a = run("k", () => add.promise, "add");
    const r = run("k", remove, "remove");
    await Promise.resolve();
    expect(remove).not.toHaveBeenCalled();
    add.resolve("added");
    await expect(a).resolves.toBe("added");
    await expect(r).resolves.toBe("removed");
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("still runs the queued action when the first one fails", async () => {
    const { run } = createInflight();
    const add = deferred<string>();
    const a = run("k", () => add.promise, "add");
    const r = run("k", async () => "removed", "remove");
    add.reject(new Error("500"));
    await expect(a).rejects.toThrow("500");
    await expect(r).resolves.toBe("removed");
  });

  it("an exclusive run waits for pending runs, and new runs wait for it", async () => {
    const order: string[] = [];
    const { run, runExclusive } = createInflight();
    const add = deferred();
    const clear = deferred();
    const a = run("t1", async () => { await add.promise; order.push("add"); }, "add");
    const c = runExclusive(async () => { order.push("clear-start"); await clear.promise; order.push("clear"); });
    const b = run("t2", async () => { order.push("add2"); }, "add");
    await Promise.resolve();
    expect(order).toEqual([]);
    add.resolve();
    await a;
    await waitTicks();
    expect(order).toEqual(["add", "clear-start"]);
    clear.resolve();
    await Promise.all([c, b]);
    expect(order).toEqual(["add", "clear-start", "clear", "add2"]);
  });

  it("add, clear, add again: the repeat runs after the clear with its own outcome (fix-hooks-sweep-f2)", async () => {
    const order: string[] = [];
    const { run, runExclusive } = createInflight();
    const add = deferred();
    const clear = deferred();
    let adds = 0;
    const addFn = async () => { adds += 1; const n = adds; if (n === 1) await add.promise; order.push(`add${n}`); return n; };
    const first = run("k", addFn, "add");
    const c = runExclusive(async () => { await clear.promise; order.push("clear"); });
    const again = run("k", addFn, "add");
    const third = run("k", addFn, "add");
    add.resolve();
    await expect(first).resolves.toBe(1);
    clear.resolve();
    await c;
    await expect(again).resolves.toBe(2);
    // A further repeat during the queued add shares it again.
    await expect(third).resolves.toBe(2);
    expect(order).toEqual(["add1", "clear", "add2"]);
  });

  it("clear, add, clear again: the second clear runs after the add (code review)", async () => {
    const order: string[] = [];
    const { run, runExclusive } = createInflight();
    const clear = deferred();
    let clears = 0;
    const clearFn = async () => { clears += 1; const n = clears; if (n === 1) await clear.promise; order.push(`clear${n}`); };
    const c1 = runExclusive(clearFn);
    const add = run("k", async () => { order.push("add"); }, "add");
    const c2 = runExclusive(clearFn);
    expect(c2).not.toBe(c1);
    clear.resolve();
    await Promise.all([c1, add, c2]);
    expect(order).toEqual(["clear1", "add", "clear2"]);
  });

  it("dedupes a repeated exclusive run", async () => {
    const { runExclusive } = createInflight();
    const fn = jest.fn(() => new Promise<void>(() => {}));
    runExclusive(fn);
    runExclusive(fn);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("groups are independent, and onSettle fires for every run", async () => {
    const onSettle = jest.fn();
    const inflight = createInflight({ onSettle });
    const blocked = deferred();
    const cleared = inflight.group(1).runExclusive(() => blocked.promise);
    const other = jest.fn(async () => undefined);
    await inflight.group(2).run("x", other, "add");
    expect(other).toHaveBeenCalledTimes(1);
    blocked.resolve();
    await cleared;
    expect(onSettle).toHaveBeenCalledTimes(2);
  });
});

async function waitTicks(n = 5) {
  for (let i = 0; i < n; i++) await Promise.resolve();
}

describe("createInflight across sessions", () => {
  afterEach(() => bindSessionUser(null));

  it("a repeat after an account switch queues behind the old run and sends its own", async () => {
    bindSessionUser(1);
    const { run } = createInflight();
    const first = deferred<string>();
    const a = jest.fn(() => first.promise);
    const pa = run("movie-550", a, "add");

    bindSessionUser(2); // in-tab sign-out, then another account signs in
    const b = jest.fn(async () => "b");
    const pb = run("movie-550", b, "add");
    expect(pb).not.toBe(pa);
    expect(b).not.toHaveBeenCalled(); // waits for the old run

    first.resolve("a");
    await expect(pa).resolves.toBe("a");
    await expect(pb).resolves.toBe("b");
    expect(b).toHaveBeenCalledTimes(1);
  });

  it("a queued write or clear whose session ended is never sent", async () => {
    bindSessionUser(1);
    const { run, runExclusive } = createInflight();
    const first = deferred();
    const pa = run("movie-550", () => first.promise, "add");
    const restore = jest.fn(async () => undefined);
    const clear = jest.fn(async () => undefined);
    const queued = [run("movie-550", restore, "restore"), runExclusive(clear)].map((p) => p.catch((e: unknown) => e));

    bindSessionUser(2); // another account signs in while both wait
    const next = jest.fn(async () => "b");
    const pb = run("movie-550", next, "add");
    first.resolve();
    await pa;
    for (const outcome of await Promise.all(queued)) expect(outcome).toBeInstanceOf(SessionEndedError);
    await expect(pb).resolves.toBe("b"); // the new account's own write still goes
    expect(restore).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });

  it("a repeated clear after an account switch runs again", async () => {
    bindSessionUser(1);
    const { runExclusive } = createInflight();
    const first = deferred();
    const pa = runExclusive(() => first.promise);
    bindSessionUser(2);
    const b = jest.fn(async () => undefined);
    const pb = runExclusive(b);
    expect(pb).not.toBe(pa);
    first.resolve();
    await pb;
    expect(b).toHaveBeenCalledTimes(1);
  });
});
