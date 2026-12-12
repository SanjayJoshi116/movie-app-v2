import { isNewVersion, scriptKey, scriptSet } from "../appVersion";

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

test("scriptSet keeps only /static/js/ scripts, as paths", () => {
  const doc = parse(
    `<script src="/static/js/main.a1.js"></script>
     <script src="${window.location.origin}/static/js/123.b2.chunk.js?x=1"></script>
     <script src="https://example.test/other.js"></script>
     <script>inline()</script>`,
  );
  expect(Array.from(scriptSet(doc)).sort()).toEqual(["/static/js/123.b2.chunk.js", "/static/js/main.a1.js"]);
});

test("scriptSet skips the chunk scripts webpack adds itself", () => {
  const doc = parse(
    `<script src="/static/js/main.a1.js"></script>
     <script src="/static/js/42.c3.chunk.js" data-webpack="cinedb:chunk-42"></script>`,
  );
  expect(Array.from(scriptSet(doc))).toEqual(["/static/js/main.a1.js"]);
});

test("isNewVersion compares sets, and an empty served set is a failed check", () => {
  const running = new Set(["/static/js/a.js", "/static/js/b.js"]);
  expect(isNewVersion(running, new Set(["/static/js/b.js", "/static/js/a.js"]))).toBe(false);
  expect(isNewVersion(running, new Set(["/static/js/a.js", "/static/js/c.js"]))).toBe(true);
  expect(isNewVersion(running, new Set(["/static/js/a.js"]))).toBe(true);
  expect(isNewVersion(running, new Set())).toBe(false);
});

test("scriptKey ignores order", () => {
  expect(scriptKey(new Set(["b", "a"]))).toBe(scriptKey(new Set(["a", "b"])));
});
