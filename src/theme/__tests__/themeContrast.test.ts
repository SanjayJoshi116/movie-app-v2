import { theme } from "antd";
import { darkThemeConfig, lightThemeConfig } from "../antdTheme";
import { ON_GOLD_TEXT } from "../../constants/ui";
import { contrast, TEXT_AA } from "../../testUtils/contrast";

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
