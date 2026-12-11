import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MutedTitlesContext, MutedTitlesProvider, useMuteActions, useMutedTitles, type MutedTitlesContextType } from "../MutedTitlesContext";
import { AuthContext } from "../AuthContext";
import { NotificationsContext } from "../../hooks/useNotifications";
import { getMutedTitles, muteTitle, unmuteTitle } from "../../api/userApi";

// mute-notification-items: the muted list is lazy, writes land only after the
// server answered, and each settled write refreshes the bell.

jest.mock("../../api/userApi", () => ({
  __esModule: true,
  currentSessionGeneration: () => 0,
  isCurrentSession: () => true,
  SessionEndedError: class extends Error {},
  getMutedTitles: jest.fn(),
  muteTitle: jest.fn(),
  unmuteTitle: jest.fn(),
}));

const mockGet = getMutedTitles as jest.Mock;
const mockMute = muteTitle as jest.Mock;
const mockUnmute = unmuteTitle as jest.Mock;
const refreshBell = jest.fn();

const auth = { user: { id: 1 }, isLoading: false, isAuthenticated: true } as never;
const DOC = { id: 1, mediaId: 10, mediaType: "movie", title: "Doc", mutedAt: "2026-12-01T10:00:00Z" };

function Shell({ children, signedIn = true }: { children: React.ReactNode; signedIn?: boolean }) {
  return (
    <AuthContext.Provider value={signedIn ? auth : ({ user: null, isLoading: false, isAuthenticated: false } as never)}>
      <NotificationsContext.Provider value={{ refresh: refreshBell } as never}>
        <MutedTitlesProvider>{children}</MutedTitlesProvider>
      </NotificationsContext.Provider>
    </AuthContext.Provider>
  );
}

let actions: Pick<MutedTitlesContextType, "mute" | "unmute" | "isMuted">;
function Actions() {
  actions = useMuteActions();
  return <div data-testid="muted">{String(actions.isMuted(10, "movie"))}</div>;
}
function List() {
  const { muted, loading, error } = useMutedTitles();
  return <div data-testid="list">{error ? "error" : loading ? "loading" : muted.map((m) => m.title).join(",") || "none"}</div>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue([DOC]);
  mockMute.mockImplementation((mediaId: number, mediaType: string, title: string) =>
    Promise.resolve({ data: { id: 2, mediaId, mediaType, title, mutedAt: "2026-12-02T10:00:00Z" } }));
  mockUnmute.mockResolvedValue({});
});

it("doesn't fetch the list until a consumer asks for it", async () => {
  render(<Shell><Actions /></Shell>);
  expect(mockGet).not.toHaveBeenCalled();
});

it("loads the list where it's shown", async () => {
  render(<Shell><List /></Shell>);
  await waitFor(() => expect(screen.getByTestId("list")).toHaveTextContent("Doc"));
});

it("a failed load is an error, not an empty list", async () => {
  mockGet.mockRejectedValue(new Error("boom"));
  render(<Shell><List /></Shell>);
  await waitFor(() => expect(screen.getByTestId("list")).toHaveTextContent("error"));
});

it("a mute applies only after the server answered, then refreshes the bell", async () => {
  let resolve!: (v: unknown) => void;
  mockMute.mockReturnValue(new Promise((r) => { resolve = r; }));
  render(<Shell><Actions /></Shell>);
  let pending!: Promise<void>;
  act(() => { pending = actions.mute(10, "movie", "Doc"); });
  expect(screen.getByTestId("muted")).toHaveTextContent("false");
  await act(async () => { resolve({ data: DOC }); await pending; });
  expect(screen.getByTestId("muted")).toHaveTextContent("true");
  // Debounced, so mutes in a row cost one poll.
  await waitFor(() => expect(refreshBell).toHaveBeenCalledTimes(1), { timeout: 3000 });
});

it("a bell refresh due when the user signs out never polls", async () => {
  const { rerender } = render(<Shell><Actions /></Shell>);
  await act(async () => { await actions.mute(10, "movie", "Doc"); });
  rerender(<Shell signedIn={false}><Actions /></Shell>);
  await act(() => new Promise((r) => setTimeout(r, 2000)));
  expect(refreshBell).not.toHaveBeenCalled();
});

it("a failed mute leaves the title unmuted and rejects", async () => {
  mockMute.mockRejectedValue(new Error("boom"));
  render(<Shell><Actions /></Shell>);
  await act(async () => { await expect(actions.mute(10, "movie", "Doc")).rejects.toThrow("boom"); });
  expect(screen.getByTestId("muted")).toHaveTextContent("false");
  expect(refreshBell).not.toHaveBeenCalled();
});

it("unmute removes it and refreshes the bell", async () => {
  render(<Shell><Actions /><List /></Shell>);
  await waitFor(() => expect(screen.getByTestId("muted")).toHaveTextContent("true"));
  await act(async () => { await actions.unmute(10, "movie"); });
  expect(mockUnmute).toHaveBeenCalledWith(10, "movie");
  expect(screen.getByTestId("muted")).toHaveTextContent("false");
  await waitFor(() => expect(refreshBell).toHaveBeenCalledTimes(1), { timeout: 3000 });
});

it("a double-click sends one mute", async () => {
  render(<Shell><Actions /></Shell>);
  await act(async () => { await Promise.all([actions.mute(10, "movie", "Doc"), actions.mute(10, "movie", "Doc")]); });
  expect(mockMute).toHaveBeenCalledTimes(1);
});

// cross-tab-library-sync: an unmute or clear in another tab must not leave
// this tab's bell hiding a title it muted here without loading the list.
it("a quiet reload before the list was requested drops this tab's mutes without fetching", async () => {
  let quietReload!: () => Promise<void>;
  function Grab() {
    quietReload = React.useContext(MutedTitlesContext)!.quietReload;
    return null;
  }
  render(<Shell><Actions /><Grab /></Shell>);
  await act(async () => { await actions.mute(10, "movie", "Doc"); });
  expect(screen.getByTestId("muted")).toHaveTextContent("true");
  await act(async () => { await quietReload(); });
  expect(screen.getByTestId("muted")).toHaveTextContent("false");
  expect(mockGet).not.toHaveBeenCalled();
});
