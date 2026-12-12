// bundle-size-budget: run with `node --test scripts/__tests__` (outside CRA's
// Jest, which only runs src/).
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const { measure, readBudget, compare, report } = require("../bundleSize");

/** A build folder with the given files (path → contents) under static/. */
function fixtureBuild(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bundle-"));
  for (const [rel, body] of Object.entries(files)) {
    const full = path.join(dir, "static", rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  }
  return dir;
}

// Random bytes barely compress, so sizes are predictable enough to compare.
const noise = (n) => crypto.randomBytes(n).toString("base64");
const gz = (s) => zlib.gzipSync(Buffer.from(s), { level: 9 }).length;

test("entry is main plus runtime-main; total adds chunks and CSS; maps skipped", () => {
  const main = noise(3000);
  const runtime = noise(500);
  const chunk = noise(2000);
  const css = "body{color:red}".repeat(50);
  const dir = fixtureBuild({
    "js/main.abc123.js": main,
    "js/runtime-main.def456.js": runtime,
    "js/12.0f0f0f.chunk.js": chunk,
    "js/main.abc123.js.map": noise(9000),
    "js/main.abc123.js.LICENSE.txt": "license text",
    "css/main.aaa111.css": css,
  });
  const sizes = measure(dir);
  assert.strictEqual(sizes.entryGzipBytes, gz(main) + gz(runtime));
  assert.strictEqual(sizes.totalGzipBytes, gz(main) + gz(runtime) + gz(chunk) + gz(css));
  assert.deepStrictEqual(sizes.entryFiles, ["main.abc123.js", "runtime-main.def456.js"]);
  assert.strictEqual(sizes.fileCount, 4);
});

test("under budget passes; over budget fails and the report says by how much", () => {
  const dir = fixtureBuild({ "js/main.abc123.js": noise(4000) });
  const sizes = measure(dir);
  const roomy = compare(sizes, { entryGzipBytes: sizes.entryGzipBytes, totalGzipBytes: sizes.totalGzipBytes });
  assert.strictEqual(roomy.over, false);
  const tight = compare(sizes, { entryGzipBytes: sizes.entryGzipBytes - 1, totalGzipBytes: 10_000_000 });
  assert.strictEqual(tight.over, true);
  assert.deepStrictEqual(tight.rows.map((r) => r.over), [true, false]);
  const text = report(sizes, tight);
  assert.match(text, /\*\*over by /);
  assert.match(text, /bundle-budget\.json/);
});

test("a missing or malformed budget file is an error, never a pass", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "budget-"));
  assert.throws(() => readBudget(path.join(dir, "nope.json")), /can't read the budget file/);
  const bad = path.join(dir, "bad.json");
  fs.writeFileSync(bad, JSON.stringify({ entryGzipBytes: 0, totalGzipBytes: 5 }));
  assert.throws(() => readBudget(bad), /entryGzipBytes must be a positive integer/);
});

test("a build without a main chunk is an error", () => {
  const dir = fixtureBuild({ "js/12.0f0f0f.chunk.js": noise(100) });
  assert.throws(() => measure(dir), /no main/);
});

test("the checked-in budget file is valid", () => {
  const budget = readBudget(path.join(__dirname, "..", "..", "bundle-budget.json"));
  assert.ok(budget.totalGzipBytes > budget.entryGzipBytes);
});
