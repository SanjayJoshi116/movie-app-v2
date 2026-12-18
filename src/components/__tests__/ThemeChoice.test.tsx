import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import { UIProvider, useUIContext } from "../../context/UIContext";
import { ThemeSegmented } from "../ThemeChoice";
import Sidebar from "../Sidebar";
import { THEME_STORAGE_KEY } from "../../utils/documentTheme";

// system-theme: Dark / Light / System on the sidebar and the phone drawer;
// System follows the device live; a saved choice is kept.

jest.mock("../../context/useAppContext", () => ({
  useAppContext: () => ({ watchlist: [], watchedList: [] }),
}));
jest.mock("../../context/AuthContext", () => {
  const { createContext } = jest.requireActual("react");
  return {
    AuthContext: createContext(null),
    useAuth: () => ({ user: null, isAuthenticated: false, logout: jest.fn() }),
  };
});
jest.mock("../SearchBox", () => () => null);
jest.mock("../NotificationBell", () => () => null);
jest.mock("../ProfileModal", () => () => null);

type Listener = () => void;
let deviceLight: boolean;
let listeners: Set<Listener>;
const realMatchMedia = window.matchMedia;

function installMatchMedia() {
  window.matchMedia = ((query: string) => {
    const mql = {
      media: query,
      get matches() {
        return query === "(prefers-color-scheme: light)" && deviceLight;
      },
      addEventListener: (_: string, l: Listener) => listeners.add(l),
      removeEventListener: (_: string, l: Listener) => listeners.delete(l),
      addListener: (l: Listener) => listeners.add(l),
      removeListener: (l: Listener) => listeners.delete(l),
    };
    return mql;
  }) as unknown as typeof window.matchMedia;
}

function switchDevice(light: boolean) {
  deviceLight = light;
  act(() => listeners.forEach((l) => l()));
}

function Probe() {
  const { theme, themePreference } = useUIContext();
  return <p data-testid="probe">{`${themePreference}:${theme}`}</p>;
}

function renderWith(ui: JSX.Element) {
  return render(
    <TestRouter>
      <UIProvider>
        {ui}
        <Probe />
      </UIProvider>
    </TestRouter>,
  );
}

const probe = () => screen.getByTestId("probe").textContent;

beforeEach(() => {
  localStorage.clear();
  deviceLight = false;
  listeners = new Set();
  installMatchMedia();
});

afterEach(() => {
  window.matchMedia = realMatchMedia;
  document.body.classList.remove("dark-theme");
  document.documentElement.classList.remove("theme-light", "theme-dark");
});

test("a new device is on System and follows the device setting live", () => {
  renderWith(<ThemeSegmented />);
  expect(probe()).toBe("system:dark");
  expect(document.body.classList.contains("dark-theme")).toBe(true);

  switchDevice(true);
  expect(probe()).toBe("system:light");
  expect(document.body.classList.contains("dark-theme")).toBe(false);
  expect(document.documentElement.classList.contains("theme-light")).toBe(true);

  switchDevice(false);
  expect(probe()).toBe("system:dark");
});

test("a saved Light is kept whatever the device says, and stops following it", () => {
  localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify("light"));
  renderWith(<ThemeSegmented />);
  expect(probe()).toBe("light:light");
  expect(listeners.size).toBe(0);
  switchDevice(false);
  expect(probe()).toBe("light:light");
});

test("the drawer's control is labelled, shows the choice and sets the preference", () => {
  renderWith(<ThemeSegmented />);
  const group = screen.getByLabelText("Theme");
  expect(within(group).getByText("System")).toBeInTheDocument();
  expect(within(group).getByRole("radio", { name: /System/ })).toBeChecked();

  fireEvent.click(within(group).getByText("Light"));
  expect(probe()).toBe("light:light");
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(JSON.stringify("light"));

  fireEvent.click(within(group).getByText("System"));
  deviceLight = false;
  expect(probe()).toBe("system:dark");
});

test("the sidebar's theme menu offers Dark, Light and System and sets the preference", async () => {
  renderWith(<Sidebar isBrowsePage={false} showFilterPanel={false} onToggleFilterPanel={() => {}} />);
  const button = screen.getByRole("button", { name: "Theme: System" });
  fireEvent.click(button);
  // The sidebar's nav menu is a "menu" too: take the dropdown's, the one with the choices.
  await screen.findByRole("menuitem", { name: /Dark$/ });
  const menu = screen.getAllByRole("menu").find((m) => within(m).queryByRole("menuitem", { name: /Dark$/ }))!;
  expect(within(menu).getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Dark", "Light", "System"]);

  fireEvent.click(within(menu).getByRole("menuitem", { name: /Dark/ }));
  expect(probe()).toBe("dark:dark");
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(JSON.stringify("dark"));
  expect(screen.getByRole("button", { name: "Theme: Dark" })).toBeInTheDocument();
});
