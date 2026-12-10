import { act, renderHook, waitFor } from "@testing-library/react";
import { notifyDismissedChanged, useDismissedRecommendations } from "../useDismissedRecommendations";
import { dismissRecommendation, getDismissedRecommendations } from "../../api/userApi";

// dismiss-recommendations: a restore keeps this visit's dismissals (they still
// hide their cards); a clear empties them; an open Hidden list reloads.

jest.mock("../../api/userApi", () => ({
  currentSessionGeneration: () => 1,
  isCurrentSession: () => true,
  SessionEndedError: class extends Error {},
  dismissRecommendation: jest.fn(),
  undismissRecommendation: jest.fn(),
  getDismissedRecommendations: jest.fn(),
}));
jest.mock("../../context/AuthContext", () => ({ useAuth: () => ({ isAuthenticated: true }) }));

const row = { id: 1, mediaId: 807, mediaType: "movie" as const, title: "Se7en", dismissedAt: "2026-12-10T10:00:00Z" };

beforeEach(() => {
  (dismissRecommendation as jest.Mock).mockResolvedValue({ data: row });
  (getDismissedRecommendations as jest.Mock).mockResolvedValue([row]);
});

async function dismissedOnce() {
  const view = renderHook(() => useDismissedRecommendations());
  await act(() => view.result.current.dismiss(807, "movie", "Se7en"));
  expect(view.result.current.dismissed).toEqual([row]);
  return view;
}

it("keeps this visit's dismissals after a restore", async () => {
  const { result } = await dismissedOnce();
  act(() => notifyDismissedChanged("restored"));
  expect(result.current.dismissed).toEqual([row]);
  expect(getDismissedRecommendations).not.toHaveBeenCalled();
});

it("empties them after a clear", async () => {
  const { result } = await dismissedOnce();
  act(() => notifyDismissedChanged("cleared"));
  expect(result.current.dismissed).toEqual([]);
});

it("reloads an open list after either change", async () => {
  const { result } = renderHook(() => useDismissedRecommendations());
  act(() => result.current.request());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(getDismissedRecommendations).toHaveBeenCalledTimes(1);
  act(() => notifyDismissedChanged("restored"));
  await waitFor(() => expect(getDismissedRecommendations).toHaveBeenCalledTimes(2));
});
