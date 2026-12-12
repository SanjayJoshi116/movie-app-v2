// bundle-size-budget: measures the gzipped production bundle. The pure part of
// scripts/check-bundle-size.js, kept here so `node --test` can reach it
// (src/ tests can't import from scripts/, and CRA's Jest only runs src/).
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

/** Every file under `dir`, recursively, as absolute paths. */
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

/** gzip level 9: nginx's level differs a little, but every run uses this one,
 *  so sizes compare fairly against the budget. */
function gzipSize(file) {
  return zlib.gzipSync(fs.readFileSync(file), { level: 9 }).length;
}

/** The entry chunk (`main.<hash>.js`, plus `runtime-main.<hash>.js` when the
 *  build emits it, as it does with INLINE_RUNTIME_CHUNK=false: what every first
 *  visit downloads before any page) and all `.js`/`.css` under build/static,
 *  gzipped. Source maps and `.LICENSE.txt` files are skipped. */
function measure(buildDir) {
  const staticDir = path.join(buildDir, "static");
  if (!fs.existsSync(staticDir)) throw new Error(`no static folder in ${buildDir}: run the build first`);
  const files = walk(staticDir).filter((f) => /\.(js|css)$/.test(f));
  let entryGzipBytes = 0;
  let totalGzipBytes = 0;
  const entryFiles = [];
  for (const file of files) {
    const size = gzipSize(file);
    totalGzipBytes += size;
    const name = path.basename(file);
    if (/^(main|runtime-main)\.[0-9a-f]+\.js$/.test(name)) {
      entryGzipBytes += size;
      entryFiles.push(name);
    }
  }
  if (!entryFiles.some((n) => n.startsWith("main."))) throw new Error("no main.<hash>.js in build/static/js");
  return { entryGzipBytes, totalGzipBytes, entryFiles: entryFiles.sort(), fileCount: files.length };
}

/** Reads bundle-budget.json; a missing or malformed file is an error, never a pass. */
function readBudget(file) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    throw new Error(`can't read the budget file ${file}: ${err.message}`);
  }
  for (const key of ["entryGzipBytes", "totalGzipBytes"]) {
    if (!Number.isInteger(data[key]) || data[key] <= 0) throw new Error(`${file}: ${key} must be a positive integer`);
  }
  return data;
}

/** Rows of size against budget, and whether any is over. */
function compare(sizes, budget) {
  const rows = [
    { label: "Entry chunk", size: sizes.entryGzipBytes, budget: budget.entryGzipBytes },
    { label: "All JS + CSS", size: sizes.totalGzipBytes, budget: budget.totalGzipBytes },
  ].map((r) => ({ ...r, over: r.size > r.budget }));
  return { rows, over: rows.some((r) => r.over) };
}

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

/** A Markdown table for the job summary (also printed to stdout). */
function report(sizes, result) {
  const lines = [
    "## Bundle size (gzipped)",
    "",
    "| | Size | Budget | Headroom |",
    "|---|---:|---:|---:|",
    ...result.rows.map(
      (r) => `| ${r.label} | ${kb(r.size)} | ${kb(r.budget)} | ${r.over ? "**over by " + kb(r.size - r.budget) + "**" : kb(r.budget - r.size)} |`,
    ),
    "",
    `Entry: ${sizes.entryFiles.join(", ")}; ${sizes.fileCount} files in all.`,
  ];
  if (result.over) {
    lines.push(
      "",
      "Over budget: find what grew (`npx source-map-explorer build/static/js/*.js` locally), or raise the budget in `bundle-budget.json` with a `note` saying why.",
    );
  }
  return lines.join("\n") + "\n";
}

module.exports = { measure, readBudget, compare, report };
