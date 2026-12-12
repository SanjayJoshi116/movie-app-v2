#!/usr/bin/env node
// bundle-size-budget: fails CI's frontend job when the built bundle outgrows
// bundle-budget.json. Usage: node scripts/check-bundle-size.js <buildDir>
const fs = require("fs");
const path = require("path");
const { measure, readBudget, compare, report } = require("./bundleSize");

function main() {
  const buildDir = path.resolve(process.argv[2] || "build");
  try {
    const budget = readBudget(path.resolve(__dirname, "..", "bundle-budget.json"));
    const sizes = measure(buildDir);
    const result = compare(sizes, budget);
    const text = report(sizes, result);
    process.stdout.write(text);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + "\n");
    return result.over ? 1 : 0;
  } catch (err) {
    process.stderr.write(`Bundle size check failed: ${err.message}\n`);
    return 1;
  }
}

process.exitCode = main();
