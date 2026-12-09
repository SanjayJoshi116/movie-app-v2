import { act, renderHook } from "@testing-library/react";
import { useSelection } from "../useSelection";

const KEYS = ["a", "b", "c", "d", "e", "f", "g"];

it("toggles one card", () => {
  const { result } = renderHook(() => useSelection(KEYS));
  act(() => result.current.toggle("b"));
  expect([...result.current.selected]).toEqual(["b"]);
  act(() => result.current.toggle("b"));
  expect(result.current.count).toBe(0);
});

it("shift selects the range from the last toggled card, either direction", () => {
  const { result } = renderHook(() => useSelection(KEYS));
  act(() => result.current.toggle("b"));
  act(() => result.current.toggle("f", { shift: true }));
  expect([...result.current.selected].sort()).toEqual(["b", "c", "d", "e", "f"]);
  expect(result.current.count).toBe(5);
  act(() => result.current.clear());
  act(() => result.current.toggle("e"));
  act(() => result.current.toggle("c", { shift: true }));
  expect([...result.current.selected].sort()).toEqual(["c", "d", "e"]);
});

it("shift range uses the anchor at click time, even when React runs the update later", () => {
  const { result } = renderHook(() => useSelection(KEYS));
  // Both clicks in one batch: the second updater runs after the first click
  // already moved the anchor, as when React defers it to the next render.
  act(() => {
    result.current.toggle("a");
    result.current.toggle("d", { shift: true });
  });
  expect([...result.current.selected].sort()).toEqual(["a", "b", "c", "d"]);
});

it("shift without an anchor toggles just that card", () => {
  const { result } = renderHook(() => useSelection(KEYS));
  act(() => result.current.toggle("d", { shift: true }));
  expect([...result.current.selected]).toEqual(["d"]);
});

it("selects every card on the page", () => {
  const { result } = renderHook(() => useSelection(KEYS));
  act(() => result.current.selectAll());
  expect(result.current.count).toBe(KEYS.length);
});

it("clears when the visible cards change", () => {
  let keys = KEYS;
  const { result, rerender } = renderHook(() => useSelection(keys));
  act(() => result.current.selectAll());
  rerender();
  expect(result.current.count).toBe(KEYS.length); // same array: kept
  keys = KEYS.slice(0, 3);
  rerender();
  expect(result.current.count).toBe(0);
});
