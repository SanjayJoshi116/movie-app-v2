import { theme as antdTheme } from "antd";
import type { ThemeConfig } from "antd";
import { RATING_GOLD, LINK_BRASS, ON_GOLD_TEXT } from "../constants/ui";

/** Dark theme only: hovered links and the selected menu entry. */
const BRIGHT_GOLD = "#ffd84d";
/** Dark theme only: pressed text. The derived shade was 4.25:1 on a dialog. */
const PRESSED_GOLD = "#d4a90f";

/** Light theme: brass text, going darker on hover and press (a lighter brass drops under 4.5:1). */
const BRASS_HOVER = "#6b5200";
const BRASS_ACTIVE = "#5a4500";

/**
 * Components that write (or fill) with the primary color: gold is 1.6:1 on the
 * light backgrounds, so there they use the links' brass.
 */
const brassPrimary = { colorPrimary: LINK_BRASS, colorPrimaryHover: BRASS_HOVER, colorPrimaryActive: BRASS_ACTIVE };

const commonTokens = {
  colorPrimary: RATING_GOLD,
  fontFamily: "'Poppins', sans-serif",
  borderRadius: 8,
  borderRadiusLG: 12,
  fontSize: 14,
  fontSizeHeading2: 30,
  fontSizeHeading4: 20,
};

export const darkThemeConfig: ThemeConfig = {
  algorithm: antdTheme.darkAlgorithm,
  token: {
    ...commonTokens,
    colorBgBase: "#0d0f1a",
    colorBgContainer: "#1a1d2e",
    colorBgElevated: "#22254b",
    colorBgLayout: "#0d0f1a",
    colorText: "#e8e8e8",
    colorTextSecondary: "#a0a0b8",
    // Explicit: the derived one was 4.1:1 on cards/popups. Text tokens stay
    // >= 4.5:1 on every background here (themeContrast.test.ts pins it).
    colorTextTertiary: "#9090a8",
    colorBorder: "#2d3060",
    colorBorderSecondary: "#232645",
    // Brand links instead of antd's blue; hover/active set too, so neither
    // derives into a shade under 4.5:1 (themeContrast.test.ts pins all three).
    colorLink: RATING_GOLD, // derived to #d3aa17, the same as colorPrimary here
    colorLinkHover: BRIGHT_GOLD,
    colorLinkActive: PRESSED_GOLD,
    // Seed for the dark algorithm, which derives #dc7870: 5.5:1 as text on
    // every background (antd's #dc4446 was 3.9:1). On a danger button's fill
    // the text is dark instead of white, like the gold button (Button below).
    colorError: "#ff8a80",
  },
  components: {
    // Dark text on the gold button (white measured ~1.6:1). Not
    // colorTextLightSolid: tooltips and badges need white.
    Button: {
      primaryColor: ON_GOLD_TEXT,
      // White on the dark theme's light red measured 3.0:1; dark text 7:1.
      dangerColor: ON_GOLD_TEXT,
      defaultActiveColor: PRESSED_GOLD,
    },
    Tabs: {
      itemActiveColor: PRESSED_GOLD,
    },
    Pagination: {
      colorPrimaryActive: PRESSED_GOLD,
    },
    // White on a solid radio button's or a picked day's gold was 2.2:1.
    Radio: {
      buttonSolidCheckedColor: ON_GOLD_TEXT,
      colorPrimaryActive: PRESSED_GOLD,
    },
    DatePicker: {
      colorTextLightSolid: ON_GOLD_TEXT,
    },
    // A white check on the gold fill was 1.6:1.
    Checkbox: {
      colorWhite: ON_GOLD_TEXT,
    },
    Rate: {
      starColor: RATING_GOLD,
    },
    // The bell's count keeps antd's red, under its white digits as before.
    Badge: {
      colorError: "#dc4446",
    },
    Card: {
      colorBgContainer: "rgba(26, 29, 46, 0.72)",
    },
    Drawer: {
      colorBgElevated: "rgba(26, 29, 46, 0.92)",
    },
    Table: {
      colorBgContainer: "#1a1d2e",
      headerBg: "#22254b",
    },
    Menu: {
      itemBg: "transparent",
      subMenuItemBg: "transparent",
      // The derived selected color (#d3aa17) was 4.0:1 on the selected fill.
      itemSelectedColor: BRIGHT_GOLD,
    },
  },
};

export const lightThemeConfig: ThemeConfig = {
  algorithm: antdTheme.defaultAlgorithm,
  token: {
    ...commonTokens,
    colorBgBase: "#f8f3e8",
    colorBgContainer: "#fffdf8",
    colorBgElevated: "#fffefb",
    colorBgLayout: "#f8f3e8",
    colorText: "#2b2620",
    // >= 4.5:1 on every light background (was #8c8168, 3.5:1); tertiary set
    // explicitly too (the derived one was 3.3:1). themeContrast.test.ts pins both.
    colorTextSecondary: "#706753",
    colorTextTertiary: "#776e58",
    colorBorder: "#e8dfc9",
    colorBorderSecondary: "#ece2c8",
    // Hover/active go darker, not lighter: a lighter brass drops under 4.5:1.
    colorLink: LINK_BRASS,
    colorLinkHover: BRASS_HOVER,
    colorLinkActive: BRASS_ACTIVE,
    // antd's #ff4d4f was 3.3:1 under white text and as text; this is 5.9:1 or
    // more both ways.
    colorError: "#b3261e",
  },
  components: {
    Button: {
      primaryColor: ON_GOLD_TEXT,
      // A default button's text on hover and press; its border stays gold.
      defaultHoverColor: BRASS_HOVER,
      defaultActiveColor: BRASS_ACTIVE,
    },
    Tabs: {
      itemSelectedColor: LINK_BRASS,
      itemHoverColor: BRASS_HOVER,
      itemActiveColor: BRASS_ACTIVE,
    },
    Pagination: brassPrimary,
    Radio: brassPrimary,
    DatePicker: brassPrimary,
    // A ticked box, a switch that's on and picked stars: gold was 1.6:1 on
    // these backgrounds, too faint to see the state.
    Checkbox: brassPrimary,
    Switch: brassPrimary,
    Rate: {
      starColor: LINK_BRASS,
    },
    // A gold tag's text: antd's own was 2.8:1 on the tag's cream.
    Tag: {
      gold7: LINK_BRASS,
    },
    Card: {
      colorBgContainer: "rgba(255, 253, 248, 0.75)",
    },
    Drawer: {
      colorBgElevated: "rgba(255, 253, 248, 0.95)",
    },
    Table: {
      colorBgContainer: "#fffdf8",
      headerBg: "#f3ead4",
    },
    Menu: {
      itemBg: "transparent",
      subMenuItemBg: "transparent",
      // Gold on the light selected fill was 1.6:1; brass like the links.
      itemSelectedColor: LINK_BRASS,
    },
  },
};
