import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import KeyboardHelp, { KEYBOARD_HELP_TITLE } from "../KeyboardHelp";

// keyboard-grids: `?` opens the key list outside fields and dialogs; Escape
// closes it and focus goes back where it was.

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

function renderShell() {
  render(
    <>
      <a href="/movie/550">Fight Club</a>
      <input aria-label="Search" />
      <KeyboardHelp />
    </>,
  );
}

it("opens on ? and closes on Escape with focus restored", async () => {
  renderShell();
  const link = screen.getByRole("link", { name: "Fight Club" });
  link.focus();
  fireEvent.keyDown(link, { key: "?" });
  const dialog = await screen.findByRole("dialog", { name: KEYBOARD_HELP_TITLE });
  expect(dialog).toHaveTextContent("Card above or below");
  expect(dialog).toHaveTextContent("Add to or remove from the watchlist");
  expect(dialog).toHaveTextContent("Skip this title");
  expect(dialog).toHaveTextContent("/Go to the search box");
  expect(dialog).toHaveTextContent("?Show this list");
  fireEvent.keyDown(dialog, { key: "Escape", code: "Escape", keyCode: 27 });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(link).toHaveFocus());
});

it("closes on an Escape pressed before focus moved into the dialog", async () => {
  renderShell();
  const link = screen.getByRole("link", { name: "Fight Club" });
  link.focus();
  fireEvent.keyDown(link, { key: "?" });
  await screen.findByRole("dialog", { name: KEYBOARD_HELP_TITLE });
  // Still on the page, as during antd's open animation.
  fireEvent.keyDown(link, { key: "Escape", code: "Escape", keyCode: 27 });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("ignores ? typed into a field", () => {
  renderShell();
  const input = screen.getByRole("textbox", { name: "Search" });
  input.focus();
  fireEvent.keyDown(input, { key: "?" });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("ignores ? with Ctrl held", () => {
  renderShell();
  fireEvent.keyDown(document.body, { key: "?", ctrlKey: true });
  expect(screen.queryByRole("dialog")).toBeNull();
});
