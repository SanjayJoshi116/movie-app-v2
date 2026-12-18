import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import NotificationBell from "../NotificationBell";
import type { NewReleaseNotification } from "../../api/userApi";

// mute-notification-items: Not interested on a bell item, with Undo.

const mockMute = jest.fn();
const mockUnmute = jest.fn();
const mockMutedKeys = new Set<string>();
jest.mock("../../context/MutedTitlesContext", () => ({
  useMuteActions: () => ({
    isMuted: (id: number, type: string) => mockMutedKeys.has(`${type}-${id}`),
    mute: mockMute,
    unmute: mockUnmute,
  }),
}));

const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showUndo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));

const item = (overrides: Partial<NewReleaseNotification>): NewReleaseNotification => ({
  kind: "release", id: 1, type: "movie", title: "Cameo Doc", posterPath: null, releaseDate: "2026-10-01",
  personName: "Greta Gerwig", role: "Self", isUnread: false, ...overrides,
});
const mockState = { items: [item({})], unreadCount: 0, hasError: false, markSeen: jest.fn() };
jest.mock("../../hooks/useNotifications", () => ({ useNotifications: () => mockState }));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  jest.clearAllMocks();
  mockMutedKeys.clear();
});

function openBell() {
  const view = render(<TestRouter><NotificationBell /></TestRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
  return view;
}

it("mutes the item, then offers Undo, which unmutes it", async () => {
  mockMute.mockImplementation(async () => { mockMutedKeys.add("movie-1"); });
  mockUnmute.mockResolvedValue(undefined);
  openBell();
  fireEvent.click(await screen.findByRole("button", { name: "Not interested: Cameo Doc" }));
  await waitFor(() => expect(mockToast.showUndo).toHaveBeenCalledWith("Hidden from notifications: Cameo Doc", expect.any(String), expect.any(Function)));
  expect(mockMute).toHaveBeenCalledWith(1, "movie", "Cameo Doc");
  const undo = mockToast.showUndo.mock.calls[0][2] as () => void;
  await act(async () => { undo(); });
  expect(mockUnmute).toHaveBeenCalledWith(1, "movie");
  expect(mockToast.showSuccess).toHaveBeenCalledWith("Cameo Doc is back in notifications");
});

it("a muted title's items leave the bell, show news included", async () => {
  mockState.items = [item({}), item({ id: 5, type: "tv", title: "Show", kind: "episode", season: 1, episode: 2 })];
  mockMutedKeys.add("tv-5");
  openBell();
  expect(await screen.findByText("Cameo Doc")).toBeInTheDocument();
  expect(screen.queryByText("Show")).not.toBeInTheDocument();
  mockState.items = [item({})];
});

it("a failed mute shows an error and keeps the item", async () => {
  mockMute.mockRejectedValue(new Error("boom"));
  openBell();
  fireEvent.click(await screen.findByRole("button", { name: "Not interested: Cameo Doc" }));
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalledWith("Failed to hide this title."));
  expect(screen.getByText("Cameo Doc")).toBeInTheDocument();
  expect(mockToast.showUndo).not.toHaveBeenCalled();
});
