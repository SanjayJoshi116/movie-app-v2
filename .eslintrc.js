// ESLint config (moved from package.json's eslintConfig in convention-guards,
// so the restricted-syntax lists below can be shared between overrides: an
// override's `no-restricted-syntax` replaces the base list, it doesn't merge).

// CLAUDE.md rules with no legitimate exception, enforced by lint.
const UTC_DAY_SLICE = {
  selector:
    "CallExpression[callee.property.name=/^(slice|substring)$/][callee.object.callee.property.name='toISOString'][arguments.length=2][arguments.1.value=10]",
  message: "toISOString() gives the UTC day. Use localISODate() (src/utils/formatDate.ts) for the device's day.",
};
const NAVIGATE_BACK = {
  selector:
    "CallExpression[callee.name='navigate'][arguments.0.type='UnaryExpression'][arguments.0.operator='-'][arguments.0.argument.value=1]",
  message: "navigate(-1) does nothing in a new tab and can leave the app. Use goBack() (src/utils/goBack.ts).",
};
const HEX_MESSAGE =
  "No color literals outside src/constants, src/theme and src/utils/colors.ts: use a named constant or theme.useToken().";
const HEX_LITERAL = {
  selector: "Literal[value=/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/]",
  message: HEX_MESSAGE,
};
const HEX_TEMPLATE = {
  selector: "TemplateElement[value.raw=/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/]",
  message: HEX_MESSAGE,
};
const TMDB_DIRECT_GET = {
  selector: "CallExpression[callee.object.name='api'][callee.property.name='get']",
  message: "TMDB GETs go through sharedGet(), which shares identical requests still in flight.",
};

const SRC_RULES = [UTC_DAY_SLICE, NAVIGATE_BACK, HEX_LITERAL, HEX_TEMPLATE];

// React Router 7 (react-router-7): one package, and tests on the app's timing.
// Like no-restricted-syntax, an override's list replaces the base one.
const ROUTER_DOM = {
  name: "react-router-dom",
  message: "React Router 7 is one package: import from \"react-router\".",
};
const BARE_MEMORY_ROUTER = {
  name: "react-router",
  importNames: ["MemoryRouter"],
  message: "Render tests through TestRouter (src/testUtils/TestRouter.tsx), which matches the app's navigation timing.",
};
// "WithStatement" is react-app's own entry for this rule, kept since an override replaces it.
const restricted = (...rules) => ["error", "WithStatement", ...rules];
const without = (...dropped) => SRC_RULES.filter((r) => !dropped.includes(r));

module.exports = {
  extends: ["react-app", "react-app/jest"],
  rules: { "no-restricted-imports": ["error", { paths: [ROUTER_DOM] }] },
  overrides: [
    {
      files: ["src/**/*.ts", "src/**/*.tsx"],
      rules: { "no-restricted-syntax": restricted(...SRC_RULES) },
    },
    {
      // The palette's homes, Stats' fixed chart palette, and tests (which
      // assert rendered colors).
      files: [
        "src/constants/**",
        "src/theme/**",
        "src/utils/colors.ts",
        "src/pages/StatsPage.tsx",
        "src/**/__tests__/**",
        "src/**/*.test.ts",
        "src/**/*.test.tsx",
      ],
      rules: { "no-restricted-syntax": restricted(...without(HEX_LITERAL, HEX_TEMPLATE)) },
    },
    {
      files: ["src/**/__tests__/**", "src/**/*.test.ts", "src/**/*.test.tsx"],
      rules: { "no-restricted-imports": ["error", { paths: [ROUTER_DOM, BARE_MEMORY_ROUTER] }] },
    },
    {
      // The one place navigate(-1) is right: goBack checks there is an in-app entry first.
      files: ["src/utils/goBack.ts"],
      rules: { "no-restricted-syntax": restricted(...without(NAVIGATE_BACK)) },
    },
    {
      files: ["src/api/tmdb.ts"],
      rules: { "no-restricted-syntax": restricted(...SRC_RULES, TMDB_DIRECT_GET) },
    },
    {
      // Playwright specs: these Jest/Testing Library rules misfire on its API.
      files: ["e2e/**/*.ts"],
      rules: {
        "testing-library/prefer-screen-queries": "off",
        "jest/valid-expect": "off",
        "jest/valid-title": "off",
      },
    },
  ],
};
