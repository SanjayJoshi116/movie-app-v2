import { theme } from "antd";
import type { ThemeConfig } from "antd";
import { darkThemeConfig, lightThemeConfig } from "../antdTheme";
import { ON_GOLD_TEXT } from "../../constants/ui";
import { contrast, NON_TEXT_AA, TEXT_AA } from "../../testUtils/contrast";

type Components = NonNullable<ThemeConfig["components"]>;
type Derived = ReturnType<typeof theme.getDesignToken>;

// theme-readability spec: secondary and tertiary text reach WCAG AA (4.5:1)
// on every page, card and popup background of both themes.
describe.each([
  ["light", lightThemeConfig],
  ["dark", darkThemeConfig],
])("%s theme", (_name, config) => {
  const t = config.token as Record<string, string | undefined>;
  const backgrounds = [t.colorBgLayout, t.colorBgContainer, t.colorBgElevated];

  it.each(["colorTextSecondary", "colorTextTertiary"])("%s is at least 4.5:1 on every background", (token) => {
    const color = t[token] ?? "";
    expect(color).toMatch(/^#[0-9a-f]{6}$/i); // set explicitly, not derived
    for (const bg of backgrounds) {
      expect(contrast(color, bg ?? "")).toBeGreaterThanOrEqual(TEXT_AA);
    }
  });

  // As rendered: the dark algorithm re-derives colorLink from its seed (gold
  // becomes the same #d3aa17 as the dark theme's primary), so read the result.
  it.each(["colorLink", "colorLinkHover", "colorLinkActive"] as const)("%s is at least 4.5:1 on every background", (token) => {
    const color = theme.getDesignToken(config)[token];
    expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    for (const bg of backgrounds) {
      expect(contrast(color, bg ?? "")).toBeGreaterThanOrEqual(TEXT_AA);
    }
  });

  it("primary button text is at least 4.5:1 on the button at rest, hover and active", () => {
    const derived = theme.getDesignToken(config);
    expect(config.components?.Button?.primaryColor).toBe(ON_GOLD_TEXT);
    for (const fill of [derived.colorPrimary, derived.colorPrimaryHover, derived.colorPrimaryActive]) {
      expect(contrast(ON_GOLD_TEXT, fill)).toBeGreaterThanOrEqual(TEXT_AA);
    }
  });

  // Backlog 76: the selected sidebar entry and danger buttons, as rendered.
  it("the selected menu entry's text is at least 4.5:1 on its fill", () => {
    const color = config.components?.Menu?.itemSelectedColor ?? "";
    expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(contrast(color, theme.getDesignToken(config).controlItemBgActive)).toBeGreaterThanOrEqual(TEXT_AA);
  });

  // Backlog 91: antd writes these with the primary color unless told otherwise.
  it("default buttons, tabs, page numbers, radio buttons and picked days are at least 4.5:1", () => {
    const derived = theme.getDesignToken(config);
    const { Button, Tabs, Pagination, Radio, DatePicker } = config.components ?? {};
    const primary = (own: { colorPrimary?: string; colorPrimaryHover?: string; colorPrimaryActive?: string } | undefined) =>
      [own?.colorPrimary ?? derived.colorPrimary, own?.colorPrimaryHover ?? derived.colorPrimaryHover,
        own?.colorPrimaryActive ?? derived.colorPrimaryActive];
    const texts = [
      Button?.defaultHoverColor ?? derived.colorPrimaryHover,
      Button?.defaultActiveColor ?? derived.colorPrimaryActive,
      Tabs?.itemSelectedColor ?? derived.colorPrimary,
      Tabs?.itemHoverColor ?? derived.colorPrimaryHover,
      Tabs?.itemActiveColor ?? derived.colorPrimaryActive,
      ...primary(Pagination), ...primary(Radio),
    ];
    for (const bg of backgrounds) {
      for (const text of texts) expect(contrast(text, bg ?? "")).toBeGreaterThanOrEqual(TEXT_AA);
    }
    for (const fill of primary(Radio)) {
      expect(contrast(Radio?.buttonSolidCheckedColor ?? derived.colorTextLightSolid, fill)).toBeGreaterThanOrEqual(TEXT_AA);
    }
    expect(contrast(DatePicker?.colorTextLightSolid ?? derived.colorTextLightSolid, primary(DatePicker)[0] ?? ""))
      .toBeGreaterThanOrEqual(TEXT_AA);
  });

  // Backlog 96: these show their state by the primary (or star) color, so it
  // must stand out from the page.
  it.each([
    ["a ticked box", (c: Components, d: Derived) => c.Checkbox?.colorPrimary ?? d.colorPrimary],
    ["a switch that's on", (c: Components, d: Derived) => c.Switch?.colorPrimary ?? d.colorPrimary],
    ["a picked star", (c: Components) => c.Rate?.starColor ?? ""],
  ])("%s is at least 3:1 on every background", (_label, pick) => {
    const color = pick(config.components ?? {}, theme.getDesignToken(config));
    expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    for (const bg of backgrounds) expect(contrast(color, bg ?? "")).toBeGreaterThanOrEqual(NON_TEXT_AA);
  });

  it("a ticked box's check is at least 3:1 on the box", () => {
    const derived = theme.getDesignToken(config);
    const { Checkbox } = config.components ?? {};
    expect(contrast(Checkbox?.colorWhite ?? derived.colorWhite, Checkbox?.colorPrimary ?? derived.colorPrimary))
      .toBeGreaterThanOrEqual(NON_TEXT_AA);
  });

  it("a gold tag's text is at least 4.5:1 on the tag", () => {
    const derived = theme.getDesignToken(config);
    expect(contrast(config.components?.Tag?.gold7 ?? derived.gold7, derived.gold1)).toBeGreaterThanOrEqual(TEXT_AA);
  });

  it("danger text is at least 4.5:1 on every background", () => {
    const { colorError } = theme.getDesignToken(config);
    for (const bg of backgrounds) {
      expect(contrast(colorError, bg ?? "")).toBeGreaterThanOrEqual(TEXT_AA);
    }
  });

  it("danger button text is at least 4.5:1 on the button at rest, hover and active", () => {
    const derived = theme.getDesignToken(config);
    const text = config.components?.Button?.dangerColor ?? derived.colorTextLightSolid;
    for (const fill of [derived.colorError, derived.colorErrorHover, derived.colorErrorActive]) {
      expect(contrast(text, fill)).toBeGreaterThanOrEqual(TEXT_AA);
    }
  });
});
