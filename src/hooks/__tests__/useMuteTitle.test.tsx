import { act, renderHook } from "@testing-library/react";
import { useMuteTitle } from "../useMuteTitle";

// The mute mockToast's Undo can outlive the session it was made in.

let mockSession = 1;
jest.mock("../../api/userApi", () => ({
  __esModule: true,
  currentSessionGeneration: () => mockSession,
  isCurrentSession: (gen: number) => gen === mockSession,
  SessionEndedError: class extends Error {},
}));

const mockMute = jest.fn(() => Promise.resolve());
const mockUnmute = jest.fn(() => Promise.resolve());
jest.mock("../../context/MutedTitlesContext", () => ({
  useMuteActions: () => ({ mute: mockMute, unmute: mockUnmute }),
}));

let mockUndo: (() => void) | undefined;
const mockToast = {
  showError: jest.fn(),
  showSuccess: jest.fn(),
  showUndo: (_msg: string, _id: string, onUndo: () => void) => { mockUndo = onUndo; },
};
jest.mock("../useToast", () => ({ useToast: () => mockToast }));

beforeEach(() => {
  mockSession = 1;
  mockUndo = undefined;
  jest.clearAllMocks();
});

it("Undo unmutes in the same session", async () => {
  const { result } = renderHook(() => useMuteTitle());
  await act(async () => { await result.current.muteTitle(10, "movie", "Doc"); });
  await act(async () => { mockUndo?.(); });
  expect(mockUnmute).toHaveBeenCalledWith(10, "movie");
});

it("Undo after the session changed does nothing", async () => {
  const { result } = renderHook(() => useMuteTitle());
  await act(async () => { await result.current.muteTitle(10, "movie", "Doc"); });
  mockSession = 2;
  await act(async () => { mockUndo?.(); });
  expect(mockUnmute).not.toHaveBeenCalled();
});
