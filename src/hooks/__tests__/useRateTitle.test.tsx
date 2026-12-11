import { act, renderHook } from "@testing-library/react";
import { useRateTitle } from "../useRateTitle";

// shared-detail-header: one save/remove path for every rating dialog.

const mockSet = jest.fn();
const mockRemove = jest.fn();
jest.mock("../../context/RatingsContext", () => ({
  useRatingsContext: () => ({ set: mockSet, remove: mockRemove }),
}));
const mockToast = { showSuccess: jest.fn(), showError: jest.fn() };
jest.mock("../useToast", () => ({ useToast: () => mockToast }));

const DUNE = { id: 1, type: "movie" as const, title: "Dune" };

beforeEach(() => {
  // resetMocks empties implementations before each test: set them here.
  mockSet.mockResolvedValue(undefined);
  mockRemove.mockResolvedValue(undefined);
});

it("saves, then reports with the title and score", async () => {
  const onSaved = jest.fn();
  const { result } = renderHook(() => useRateTitle({ onSaved }));
  await act(async () => { await result.current.save(DUNE, 8, "great"); });
  expect(mockSet).toHaveBeenCalledWith(1, "movie", "Dune", 8, "great");
  expect(mockToast.showSuccess).toHaveBeenCalledWith("Rated Dune 8/10");
  expect(onSaved).toHaveBeenCalledWith(DUNE, 8);
});

it("removes, then reports which rating was removed", async () => {
  const onRemoved = jest.fn();
  const { result } = renderHook(() => useRateTitle({ onRemoved }));
  await act(async () => { await result.current.remove(DUNE); });
  expect(mockRemove).toHaveBeenCalledWith(1, "movie");
  expect(mockToast.showSuccess).toHaveBeenCalledWith("Removed your rating of Dune");
  expect(onRemoved).toHaveBeenCalledWith(DUNE);
});

it("sends and names a blank stored title by its label", async () => {
  const { result } = renderHook(() => useRateTitle());
  await act(async () => { await result.current.save({ id: 7, type: "tv", title: "  " }, 6, ""); });
  expect(mockSet).toHaveBeenCalledWith(7, "tv", "Untitled (#7)", 6, "");
  expect(mockToast.showSuccess).toHaveBeenCalledWith("Rated Untitled (#7) 6/10");
});

it("a failed save shows the error, rethrows and skips onSaved", async () => {
  const err = new Error("down");
  mockSet.mockRejectedValue(err);
  const onSaved = jest.fn();
  const { result } = renderHook(() => useRateTitle({ onSaved }));
  await act(async () => {
    await expect(result.current.save(DUNE, 8, "")).rejects.toBe(err);
  });
  expect(mockToast.showError).toHaveBeenCalledWith("Failed to save rating.");
  expect(mockToast.showSuccess).not.toHaveBeenCalled();
  expect(onSaved).not.toHaveBeenCalled();
});

it("a failed removal shows the error, rethrows and skips onRemoved", async () => {
  const err = new Error("down");
  mockRemove.mockRejectedValue(err);
  const onRemoved = jest.fn();
  const { result } = renderHook(() => useRateTitle({ onRemoved }));
  await act(async () => {
    await expect(result.current.remove(DUNE)).rejects.toBe(err);
  });
  expect(mockToast.showError).toHaveBeenCalledWith("Failed to remove rating.");
  expect(onRemoved).not.toHaveBeenCalled();
});
