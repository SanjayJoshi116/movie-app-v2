import axe from "axe-core";

// axe-checks: the accessibility rule check for Jest, on plain axe-core (the
// same exact version as @axe-core/playwright's), not jest-axe, which brings a
// second axe-core and a Jest 30 matcher library into Jest 27.
//
// color-contrast is off: jsdom computes no styles (themeContrast.test.ts and
// e2e/theme-readability.spec.ts cover contrast). region is off: a dialog
// rendered alone has no page landmarks around it.
const OPTIONS: axe.RunOptions = {
  rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
};

/** Fails with each violation's rule, help text and target when `root` has any. */
export async function expectNoAxeViolations(root: Element = document.body): Promise<void> {
  const { violations } = await axe.run(root, OPTIONS);
  if (violations.length === 0) return;
  const report = violations
    .map((v) => `${v.id} (${v.impact ?? "?"}): ${v.help}\n${v.nodes.map((n) => `  at ${n.target.join(" ")}`).join("\n")}`)
    .join("\n\n");
  throw new Error(`axe found ${violations.length} accessibility violation(s):\n\n${report}`);
}
