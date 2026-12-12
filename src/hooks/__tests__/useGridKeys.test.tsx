import { createPortal } from "react-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { useGridKeys } from "../useGridKeys";

// keyboard-grids: arrows move by card position, never by a column count.

jest.mock("../useScrollBehavior", () => ({ useScrollBehavior: () => "auto" }));

const COLUMNS = 3;
const CARD_W = 100;
const CARD_H = 150;
const GAP = 20;

/** Seven cards laid out three to a row (the last row holds one). */
function Grid({ count = 7 }: { count?: number }) {
  const onKeyDown = useGridKeys();
  return (
    <>
      <input aria-label="Search" />
      <div data-testid="grid" onKeyDown={onKeyDown}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} data-index={i}>
            <a href={`/movie/${i + 1}`} className="card-link" aria-label={`Card ${i + 1}`}>poster</a>
            <button type="button">{`Watch ${i + 1}`}</button>
          </div>
        ))}
        {/* A card's dialog: portalled out of the grid's DOM, but React still
            bubbles its keys to the grid's onKeyDown. */}
        {createPortal(<div role="dialog"><button type="button">In dialog</button></div>, document.body)}
      </div>
    </>
  );
}

beforeEach(() => {
  jest.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function rect(this: HTMLElement) {
    // The layout stub has to read the element it measures.
    // eslint-disable-next-line testing-library/no-node-access
    const cell = this.closest("[data-index]");
    const i = Number(cell?.getAttribute("data-index") ?? 0);
    const left = (i % COLUMNS) * (CARD_W + GAP);
    const top = Math.floor(i / COLUMNS) * (CARD_H + GAP);
    return { left, top, width: CARD_W, height: CARD_H, right: left + CARD_W, bottom: top + CARD_H, x: left, y: top, toJSON: () => ({}) } as DOMRect;
  });
});

afterEach(() => jest.restoreAllMocks());

const card = (n: number) => screen.getByRole("link", { name: `Card ${n}` });

function press(key: string, from: HTMLElement = document.activeElement as HTMLElement, init: Partial<KeyboardEventInit> = {}) {
  fireEvent.keyDown(from, { key, ...init });
}

it("Right at a row end goes to the first card of the next row", () => {
  render(<Grid />);
  card(3).focus();
  press("ArrowRight");
  expect(card(4)).toHaveFocus();
});

it("Left goes to the previous card in reading order", () => {
  render(<Grid />);
  card(4).focus();
  press("ArrowLeft");
  expect(card(3)).toHaveFocus();
});

it("Down picks the card below, Up the card above", () => {
  render(<Grid />);
  card(2).focus();
  press("ArrowDown");
  expect(card(5)).toHaveFocus();
  press("ArrowUp");
  expect(card(2)).toHaveFocus();
});

it("Down into a short last row picks the horizontally closest card", () => {
  render(<Grid />);
  card(6).focus();
  press("ArrowDown");
  expect(card(7)).toHaveFocus();
});

it("moves from a card's own button too", () => {
  render(<Grid />);
  const button = screen.getByRole("button", { name: "Watch 1" });
  button.focus();
  press("ArrowRight");
  expect(card(2)).toHaveFocus();
});

it("Home and End go to the first and last card", () => {
  render(<Grid />);
  card(5).focus();
  press("End");
  expect(card(7)).toHaveFocus();
  press("Home");
  expect(card(1)).toHaveFocus();
});

it.each([
  { start: 1, key: "ArrowLeft" },
  { start: 1, key: "ArrowUp" },
  { start: 7, key: "ArrowRight" },
  { start: 7, key: "ArrowDown" },
])("does nothing at an edge ($key from card $start)", ({ start, key }) => {
  render(<Grid />);
  card(start).focus();
  press(key);
  expect(card(start)).toHaveFocus();
});

it("leaves a key in a text field alone", () => {
  render(<Grid />);
  const input = screen.getByRole("textbox", { name: "Search" });
  input.focus();
  press("ArrowDown");
  expect(input).toHaveFocus();
});

it("leaves a key inside a portalled dialog alone, though React bubbles it to the grid", () => {
  render(<Grid />);
  const inDialog = screen.getByRole("button", { name: "In dialog" });
  inDialog.focus();
  press("ArrowRight");
  expect(inDialog).toHaveFocus();
});

it.each(["ctrlKey", "altKey", "metaKey", "shiftKey"])("ignores arrows with %s held", (modifier) => {
  render(<Grid />);
  card(1).focus();
  press("ArrowRight", card(1), { [modifier]: true });
  expect(card(1)).toHaveFocus();
});

it("leaves Tab alone and adds no tabindex, so the Tab order is unchanged", () => {
  render(<Grid />);
  card(1).focus();
  // fireEvent returns false when a handler called preventDefault.
  expect(fireEvent.keyDown(card(1), { key: "Tab" })).toBe(true);
  // No role query finds "any element with a tabindex"; the attribute is the point.
  // eslint-disable-next-line testing-library/no-node-access
  expect(screen.getByTestId("grid").querySelectorAll("[tabindex]")).toHaveLength(0);
});

it("handles an arrow it moves on, so the page doesn't scroll as well", () => {
  render(<Grid />);
  card(1).focus();
  expect(fireEvent.keyDown(card(1), { key: "ArrowDown" })).toBe(false);
});
