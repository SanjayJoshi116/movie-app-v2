import type { ReactNode } from "react";
import { Segmented, Typography } from "antd";
import { DesktopOutlined, MoonOutlined, SunOutlined } from "@ant-design/icons";
import { useUIContext } from "../context/UIContext";
import type { ThemePreference } from "../types";

interface ThemeChoiceItem {
  value: ThemePreference;
  label: string;
  icon: ReactNode;
}

const SYSTEM_CHOICE: ThemeChoiceItem = { value: "system", label: "System", icon: <DesktopOutlined /> };

/** The three theme choices (system-theme), in the order every control shows them. */
export const THEME_CHOICES: ThemeChoiceItem[] = [
  { value: "dark", label: "Dark", icon: <MoonOutlined /> },
  { value: "light", label: "Light", icon: <SunOutlined /> },
  SYSTEM_CHOICE,
];

export function themeChoice(pref: ThemePreference): ThemeChoiceItem {
  return THEME_CHOICES.find((c) => c.value === pref) ?? SYSTEM_CHOICE;
}

/** The phone control: a labelled Dark / Light / System switch, applied on change. */
export function ThemeSegmented() {
  const { themePreference, setThemePreference } = useUIContext();
  return (
    <div className="theme-segmented-row">
      <Typography.Text id="theme-choice-label" strong>Theme</Typography.Text>
      <Segmented<ThemePreference>
        aria-labelledby="theme-choice-label"
        value={themePreference}
        onChange={setThemePreference}
        options={THEME_CHOICES}
      />
    </div>
  );
}
