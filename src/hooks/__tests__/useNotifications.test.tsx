import React from "react";
import { renderHook, act, waitFor } from "@testing-library/react";
import { fetchNewReleaseNotifications, markNotificationsSeen } from "../../api/userApi";
import { NEWS_REFRESH_DEBOUNCE_MS, NotificationsProvider, useNotifications } from "../useNotifications";
import { notifyEpisodeProgressChanged } from "../useEpisodeProgress";
import { notifyNewsChanged } from "../../utils/newsChanges";
import { AuthContext } from "../../context/AuthContext";
import { UIContext } from "../../context/UIContext";
import type { UIContextType } from "../../types";
import { FollowedPeopleContext, type FollowedPeopleContextType } from "../../context/FollowedPeopleContext";

jest.mock("../../api/userApi", () => {
  const actual = jest.requireActual("../../api/userApi");
  return {
    ...actual,
    __esModule: true,
    default: { get: jest.fn(), interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } } },
    fetchNewReleaseNotifications: jest.fn(),
    markNotificationsSeen: jest.fn(),
  };
});

const mockPoll = fetchNewReleaseNotifications as jest.Mock;
const mockMarkSeen = markNotificationsSeen as jest.Mock;

const auth = {
  user: { id: 1, username: "u", email: "", first_name: "", last_name: "", is_staff: false, avatar_url: null, email_verified: false },
  isLoading: false, isAuthenticated: true,
  login: jest.fn(), register: jest.fn(), logout: jest.fn(), updateProfile: jest.fn(), setUserData: jest.fn(),
};
const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(AuthContext.Provider, { value: auth }, React.createElement(NotificationsProvider, null, children));

const unread = {
  items: [{ id: 1, type: "movie", title: "New One", posterPath: null, releaseDate: "2026-10-01", personName: "P", seenKey: "1:movie", isUnread: true }],
  unreadCount: 1,
};

describe("useNotifications", () => {
  beforeEach(() => {
    mockPoll.mockReset();
    mockMarkSeen.mockReset().mockResolvedValue({});
  });

  it("keeps marked items read when a poll in flight still answers with them unread, and adds its news", async () => {
    mockPoll.mockResolvedValueOnce({ data: unread });
    const { result } = renderHook(() => useNotifications(), { wrapper });
    await waitFor(() => expect(result.current.unreadCount).toBe(1));

    let answerPoll!: (v: unknown) => void;
    mockPoll.mockReturnValueOnce(new Promise((res) => { answerPoll = res; }));
    act(() => result.current.refresh());
    await act(async () => { await result.current.markSeen(); });
    const late = { ...unread.items[0], id: 2, seenKey: "2:movie" };
    await act(async () => { answerPoll({ data: { items: [late, ...unread.items], unreadCount: 2 } }); });

    expect(result.current.items.map((i) => [i.id, i.isUnread])).toEqual([[2, true], [1, false]]);
    expect(result.current.unreadCount).toBe(1);
    expect(mockPoll).toHaveBeenCalledTimes(2);
  });

  it("shows items unread again when marking them failed", async () => {
    mockPoll.mockResolvedValue({ data: unread });
    const { result } = renderHook(() => useNotifications(), { wrapper });
    await waitFor(() => expect(result.current.unreadCount).toBe(1));
    mockMarkSeen.mockRejectedValueOnce(new Error("offline"));
    await act(async () => { await result.current.markSeen(); });
    expect(result.current.unreadCount).toBe(0);
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.unreadCount).toBe(1));
  });

  it("sends the region with the poll, and polls again when it changes", async () => {
    mockPoll.mockResolvedValue({ data: unread });
    let region = "DE";
    const regionWrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(UIContext.Provider, { value: { region } as UIContextType }, wrapper({ children }));
    const { rerender } = renderHook(() => useNotifications(), { wrapper: regionWrapper });
    await waitFor(() => expect(mockPoll).toHaveBeenCalledWith("DE"));

    region = "IN";
    rerender();
    await waitFor(() => expect(mockPoll).toHaveBeenLastCalledWith("IN"));
    expect(mockPoll).toHaveBeenCalledTimes(2);
  });

  it("keeps the badge cleared for a poll that started while the mark-seen request was in flight", async () => {
    jest.useFakeTimers();
    try {
      mockPoll.mockResolvedValueOnce({ data: unread });
      const { result } = renderHook(() => useNotifications(), { wrapper });
      await waitFor(() => expect(result.current.unreadCount).toBe(1));

      let finishMark!: (v: unknown) => void;
      mockMarkSeen.mockReturnValueOnce(new Promise((res) => { finishMark = res; }));
      let marking!: Promise<void>;
      act(() => { marking = result.current.markSeen(); });
      // The next scheduled poll starts after the click, before the server has the mark.
      let answerPoll!: (v: unknown) => void;
      mockPoll.mockReturnValueOnce(new Promise((res) => { answerPoll = res; }));
      act(() => { jest.advanceTimersByTime(3 * 60 * 1000); });
      expect(mockPoll).toHaveBeenCalledTimes(2);

      await act(async () => { finishMark({}); await marking; });
      await act(async () => { answerPoll({ data: unread }); });
      expect(result.current.unreadCount).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it("sends the keys of the items on screen with mark-seen", async () => {
    mockPoll.mockResolvedValue({ data: unread });
    const { result } = renderHook(() => useNotifications(), { wrapper });
    await waitFor(() => expect(result.current.unreadCount).toBe(1));
    await act(async () => { await result.current.markSeen(); });
    expect(mockMarkSeen).toHaveBeenCalledWith(["1:movie"]);
  });

  it("applies a poll when nothing was marked seen meanwhile", async () => {
    mockPoll.mockResolvedValue({ data: unread });
    const { result } = renderHook(() => useNotifications(), { wrapper });
    await waitFor(() => expect(result.current.unreadCount).toBe(1));
    expect(result.current.items[0]?.isUnread).toBe(true);
  });
});

describe("refresh after a follow change", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockPoll.mockReset().mockResolvedValue({ data: { items: [], unreadCount: 0 } });
  });
  afterEach(() => jest.useRealTimers());

  /** A FollowedPeopleContext whose change counter the test moves. */
  function renderWithFollows() {
    const state = { changes: 0 };
    const withFollows = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        AuthContext.Provider, { value: auth },
        React.createElement(
          FollowedPeopleContext.Provider, { value: { changes: state.changes } as unknown as FollowedPeopleContextType },
          React.createElement(NotificationsProvider, null, children),
        ),
      );
    const view = renderHook(() => useNotifications(), { wrapper: withFollows });
    const change = () => { state.changes += 1; view.rerender(); };
    return { ...view, change };
  }

  it("polls again shortly after the followed-people change counter moves, not on mount", async () => {
    const { change } = renderWithFollows();
    await waitFor(() => expect(mockPoll).toHaveBeenCalledTimes(1));

    change();
    act(() => { jest.advanceTimersByTime(NEWS_REFRESH_DEBOUNCE_MS - 1); });
    expect(mockPoll).toHaveBeenCalledTimes(1);
    act(() => { jest.advanceTimersByTime(1); });
    await waitFor(() => expect(mockPoll).toHaveBeenCalledTimes(2));
  });

  it("polls again shortly after episode progress was restored or cleared", async () => {
    renderWithFollows();
    await waitFor(() => expect(mockPoll).toHaveBeenCalledTimes(1));
    act(() => notifyEpisodeProgressChanged());
    act(() => { jest.advanceTimersByTime(NEWS_REFRESH_DEBOUNCE_MS); });
    await waitFor(() => expect(mockPoll).toHaveBeenCalledTimes(2));
  });

  it("polls once shortly after a burst of library writes in this tab", async () => {
    renderWithFollows();
    await waitFor(() => expect(mockPoll).toHaveBeenCalledTimes(1));
    act(() => { notifyNewsChanged(); notifyNewsChanged(); });
    act(() => { jest.advanceTimersByTime(NEWS_REFRESH_DEBOUNCE_MS); });
    await waitFor(() => expect(mockPoll).toHaveBeenCalledTimes(2));
    act(() => { jest.advanceTimersByTime(NEWS_REFRESH_DEBOUNCE_MS * 2); });
    expect(mockPoll).toHaveBeenCalledTimes(2);
  });

  it("refreshes once for a burst of follow changes", async () => {
    const { change } = renderWithFollows();
    await waitFor(() => expect(mockPoll).toHaveBeenCalledTimes(1));

    for (let i = 0; i < 5; i++) {
      change();
      act(() => { jest.advanceTimersByTime(200); });
    }
    act(() => { jest.advanceTimersByTime(NEWS_REFRESH_DEBOUNCE_MS); });
    await waitFor(() => expect(mockPoll).toHaveBeenCalledTimes(2));
    act(() => { jest.advanceTimersByTime(NEWS_REFRESH_DEBOUNCE_MS * 2); });
    expect(mockPoll).toHaveBeenCalledTimes(2);
  });

  it("an earlier refresh that answers last doesn't replace the newer one", async () => {
    const answers: ((v: unknown) => void)[] = [];
    mockPoll.mockImplementation(() => new Promise((res) => { answers.push(res); }));
    const { result, change } = renderWithFollows();
    await waitFor(() => expect(answers).toHaveLength(1)); // the mount poll, still pending

    change();
    act(() => { jest.advanceTimersByTime(NEWS_REFRESH_DEBOUNCE_MS); });
    await waitFor(() => expect(answers).toHaveLength(2));

    await act(async () => { answers[1]!({ data: unread }); });
    await act(async () => { answers[0]!({ data: { items: [], unreadCount: 0 } }); });
    expect(result.current.unreadCount).toBe(1);
    expect(result.current.items).toHaveLength(1);
  });
});

describe("polling only while the tab is visible", () => {
  const POLL_MS = 3 * 60 * 1000;
  let visibility: DocumentVisibilityState;
  let visibilitySpy: jest.SpyInstance;

  const setVisibility = (next: DocumentVisibilityState) => {
    visibility = next;
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    visibility = "visible";
    visibilitySpy = jest.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    mockPoll.mockReset().mockResolvedValue({ data: { items: [], unreadCount: 0 } });
  });
  afterEach(() => {
    visibilitySpy.mockRestore();
    jest.useRealTimers();
  });

  /** Auth and follow-change counter the test moves. */
  function renderControlled() {
    const state = { changes: 0, isAuthenticated: true };
    const controlled = ({ children }: { children: React.ReactNode }) =>
      React.createElement(
        AuthContext.Provider, { value: { ...auth, isAuthenticated: state.isAuthenticated } },
        React.createElement(
          FollowedPeopleContext.Provider, { value: { changes: state.changes } as unknown as FollowedPeopleContextType },
          React.createElement(NotificationsProvider, null, children),
        ),
      );
    const view = renderHook(() => useNotifications(), { wrapper: controlled });
    const change = () => { state.changes += 1; view.rerender(); };
    const signOut = () => { state.isAuthenticated = false; view.rerender(); };
    return { ...view, change, signOut };
  }

  it("sends nothing while hidden", async () => {
    renderControlled();
    await waitFor(() => expect(mockPoll).toHaveBeenCalledTimes(1));

    setVisibility("hidden");
    act(() => { jest.advanceTimersByTime(10 * 60 * 1000); });
    expect(mockPoll).toHaveBeenCalledTimes(1);
  });

  it("polls once on return past due, then resumes the interval from that poll", async () => {
    renderControlled();
    await waitFor(() => expect(mockPoll).toHaveBeenCalledTimes(1));

    setVisibility("hidden");
    act(() => { jest.advanceTimersByTime(POLL_MS + 1000); });
    setVisibility("visible");
    expect(mockPoll).toHaveBeenCalledTimes(2);

    act(() => { jest.advanceTimersByTime(POLL_MS - 1); });
    expect(mockPoll).toHaveBeenCalledTimes(2);
    act(() => { jest.advanceTimersByTime(1); });
    expect(mockPoll).toHaveBeenCalledTimes(3);
  });

  it("a quick switch sends nothing extra and keeps the schedule", async () => {
    renderControlled();
    await waitFor(() => expect(mockPoll).toHaveBeenCalledTimes(1));

    act(() => { jest.advanceTimersByTime(60 * 1000); });
    setVisibility("hidden");
    act(() => { jest.advanceTimersByTime(10 * 1000); });
    setVisibility("visible");
    expect(mockPoll).toHaveBeenCalledTimes(1);

    act(() => { jest.advanceTimersByTime(POLL_MS - 70 * 1000 - 1); });
    expect(mockPoll).toHaveBeenCalledTimes(1);
    act(() => { jest.advanceTimersByTime(1); });
    expect(mockPoll).toHaveBeenCalledTimes(2);
  });

  it("a follow change that falls due while hidden is sent once on return", async () => {
    const { change } = renderControlled();
    await waitFor(() => expect(mockPoll).toHaveBeenCalledTimes(1));

    change();
    setVisibility("hidden");
    act(() => { jest.advanceTimersByTime(NEWS_REFRESH_DEBOUNCE_MS * 2); });
    expect(mockPoll).toHaveBeenCalledTimes(1);

    setVisibility("visible");
    expect(mockPoll).toHaveBeenCalledTimes(2);
    setVisibility("hidden");
    setVisibility("visible");
    expect(mockPoll).toHaveBeenCalledTimes(2);
  });

  it("signing out while hidden clears the bell", async () => {
    mockPoll.mockResolvedValue({ data: unread });
    const { result, signOut } = renderControlled();
    await waitFor(() => expect(result.current.unreadCount).toBe(1));

    setVisibility("hidden");
    signOut();
    expect(result.current.unreadCount).toBe(0);
    expect(result.current.items).toEqual([]);
    setVisibility("visible");
    act(() => { jest.advanceTimersByTime(POLL_MS * 2); });
    expect(mockPoll).toHaveBeenCalledTimes(1);
  });
});
