import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import {
  fetchFollowedPeopleRecommendations,
  fetchForYouRecommendations,
  fetchPersonalizedRecommendations,
} from "../../api/userApi";
import RecommendationsPage from "../RecommendationsPage";

jest.mock("../../api/userApi", () => ({
  __esModule: true,
  fetchForYouRecommendations: jest.fn(),
  fetchPersonalizedRecommendations: jest.fn(),
  fetchFollowedPeopleRecommendations: jest.fn(),
  saveSessionCache: jest.fn(),
  currentSessionGeneration: () => 1,
  isCurrentSession: () => true,
  SessionEndedError: class extends Error {},
}));
type MockDismissedRow = { id: number; mediaId: number; mediaType: string; title: string; dismissedAt: string };
const mockDismissed = {
  dismissed: [] as MockDismissedRow[], // the list the hook starts with
  request: jest.fn(), dismiss: jest.fn(), undismiss: jest.fn(),
};
// Keeps its list like the real hook: a write lands once its server call resolves.
jest.mock("../../hooks/useDismissedRecommendations", () => ({
  useDismissedRecommendations: () => {
    const { useState } = jest.requireActual("react");
    const [list, setList] = useState(mockDismissed.dismissed);
    const without = (rows: MockDismissedRow[], id: number, type: string) =>
      rows.filter((d) => !(d.mediaId === id && d.mediaType === type));
    return {
      dismissed: list, loading: false, error: false, retry: () => {}, request: mockDismissed.request,
      dismiss: async (id: number, type: string, title: string) => {
        await mockDismissed.dismiss(id, type, title);
        setList((rows: MockDismissedRow[]) => [{ id: 0, mediaId: id, mediaType: type, title, dismissedAt: "" }, ...without(rows, id, type)]);
      },
      undismiss: async (id: number, type: string) => {
        await mockDismissed.undismiss(id, type);
        setList((rows: MockDismissedRow[]) => without(rows, id, type));
      },
    };
  },
}));
const mockWatchlist = { isIn: jest.fn(() => false), add: jest.fn(), remove: jest.fn() };
const mockWatched = { isWatched: jest.fn(() => false), add: jest.fn(), remove: jest.fn(), toggle: jest.fn() };
jest.mock("../../context/WatchlistContext", () => ({ useWatchlistContext: () => mockWatchlist }));
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: () => mockWatched }));
// The real dialog fetches TMDB details; this stand-in only confirms.
jest.mock("../../components/MarkWatchedModal", () => ({
  MarkWatchedModal: ({ open, onConfirm }: { open: boolean; onConfirm: (d: object) => Promise<void> }) =>
    open ? <button onClick={() => { onConfirm({ runtimeMinutes: 120 }).catch(() => {}); }}>Confirm watched</button> : null,
}));
jest.mock("../../hooks/useActionIconColor", () => ({ useActionIconColor: () => "black" }));
// The rate prompt has its own tests (RateQueuePrompt.test.tsx).
jest.mock("../../components/RateQueuePrompt", () => ({ RateQueuePrompt: () => null }));
const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showUndo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));

// antd's Modal (Mark as watched) can pass 5 s on a first render on a busy machine.
jest.setTimeout(20_000);

const mockForYou = fetchForYouRecommendations as jest.Mock;
const mockPersonalized = fetchPersonalizedRecommendations as jest.Mock;
const mockFollowed = fetchFollowedPeopleRecommendations as jest.Mock;

const section = (key: string, title: string) => ({
  key, label: `Because of ${key}`, items: [{ id: 1, type: "movie", title, posterPath: null, voteAverage: 7 }],
});

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  sessionStorage.clear();
  jest.clearAllMocks();
  mockWatchlist.isIn.mockReturnValue(false);
  mockWatched.isWatched.mockReturnValue(false);
  mockWatchlist.add.mockResolvedValue(undefined);
  mockWatched.add.mockResolvedValue(undefined);
  mockDismissed.dismiss.mockResolvedValue(undefined);
  mockDismissed.undismiss.mockResolvedValue(undefined);
  mockDismissed.dismissed = [];
});

const renderPage = () => render(<TestRouter><RecommendationsPage /></TestRouter>);

it("keeps loaded groups and shows an inline error when another group fails", async () => {
  mockForYou.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [section("a", "Se7en")] } });
  mockPersonalized.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [] } });
  mockFollowed.mockRejectedValue(new Error("boom"));
  renderPage();
  expect(await screen.findByText("Some recommendations couldn't be loaded.")).toBeInTheDocument();
  expect(screen.getByText("Se7en")).toBeInTheDocument();
  expect(screen.queryByText("Couldn't load recommendations")).toBeNull();
});

describe("tomorrow's TMDB budget (tmdb-budget-notice)", () => {
  const note = /2,000 titles still need details, and up to 1,000 are fetched each day/;
  const answer = (detailsPending: number, tmdbBudgetSpent: boolean) => {
      mockForYou.mockResolvedValue({
      data: { seedCount: 1, status: "ready", sections: [section("a", "Se7en")], detailsPending, tmdbBudgetSpent },
    });
    mockPersonalized.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [] } });
    mockFollowed.mockResolvedValue({ data: [] });
  };

  it("says more titles come tomorrow when details wait and the budget is spent", async () => {
    answer(2000, true);
    renderPage();
    expect(await screen.findByText(note)).toBeInTheDocument();
  });

  it.each([[2000, false], [0, true]])("says nothing for %s pending with spent=%s", async (pending, spent) => {
    answer(pending, spent);
    renderPage();
    expect(await screen.findByText("Se7en")).toBeInTheDocument();
    expect(screen.queryByText(/built from part of your library/)).toBeNull();
  });
});

it("still shows the computing state when a group fails while another is pending", async () => {
  mockForYou.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [] } });
  mockPersonalized.mockResolvedValue({ data: { seedCount: 1, status: "pending", sections: [] } });
  mockFollowed.mockRejectedValue(new Error("boom"));
  renderPage();
  expect(await screen.findByText("Some recommendations couldn't be loaded.")).toBeInTheDocument();
  expect(screen.getByText(/Crunching your watch history/)).toBeInTheDocument();
});

it("shows the load error, not the computing state, when no result is available", async () => {
  mockForYou.mockResolvedValue({ data: { seedCount: 1, status: "unavailable", sections: [] } });
  mockPersonalized.mockResolvedValue({ data: { seedCount: 1, status: "unavailable", sections: [] } });
  mockFollowed.mockResolvedValue({ data: [] });
  renderPage();
  expect(await screen.findByText("Couldn't load recommendations")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  expect(screen.queryByText(/Crunching your watch history/)).toBeNull();
  expect(screen.queryByText("Recommendations are taking longer than usual.")).toBeNull();
  expect(mockForYou).toHaveBeenCalledTimes(1); // no polling
});

it("Retry refetches every group", async () => {
  mockForYou.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [section("a", "Se7en")] } });
  mockPersonalized.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [] } });
  mockFollowed.mockRejectedValueOnce(new Error("boom")).mockResolvedValue({ data: [] });
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await screen.findByText("Se7en");
  expect(mockFollowed).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("Some recommendations couldn't be loaded.")).toBeNull();
});

// rec-seed-status: the empty state and the "based on" line come from the
// server's seed count, never from the page's own library data.
describe("seed count from the server", () => {
  const answer = (seedCount: number, sections = [section("a", "Se7en")]) => {
    mockForYou.mockResolvedValue({ data: { seedCount, status: "ready", sections } });
    mockPersonalized.mockResolvedValue({ data: { seedCount, status: "ready", sections: [] } });
    mockFollowed.mockResolvedValue({ data: [] });
  };

  it("shows recommendations and the server's count", async () => {
    answer(4);
    renderPage();
    expect(await screen.findByText("Se7en")).toBeInTheDocument();
    expect(screen.getByText("Recommendations based on 4 titles you've watched or rated")).toBeInTheDocument();
    expect(screen.queryByText(/Nothing to recommend from yet/)).toBeNull();
  });

  it("says title, not titles, for one", async () => {
    answer(1);
    renderPage();
    expect(await screen.findByText("Recommendations based on 1 title you've watched or rated")).toBeInTheDocument();
  });

  it("shows the empty state with the welcome link at 0", async () => {
    answer(0, []);
    renderPage();
    expect(await screen.findByText(/Nothing to recommend from yet/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rate a few titles you've seen" })).toBeInTheDocument();
    expect(screen.queryByText(/Recommendations based on/)).toBeNull();
  });

  it("decides nothing before the server answers", () => {
    mockForYou.mockReturnValue(new Promise(() => {}));
    mockPersonalized.mockReturnValue(new Promise(() => {}));
    mockFollowed.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.queryByText(/Nothing to recommend from yet/)).toBeNull();
    expect(screen.queryByText(/Recommendations based on/)).toBeNull();
    expect(mockForYou).toHaveBeenCalledTimes(1);
  });

  it("refetches a saved snapshot that has no seed count", async () => {
    sessionStorage.setItem("cinedb_recommendations", JSON.stringify({
      sections: [section("a", "Old")], personalizedSections: [], followedSections: [],
      scrollY: 0, ts: Date.now(), complete: true,
    }));
    answer(2);
    renderPage();
    expect(await screen.findByText("Recommendations based on 2 titles you've watched or rated")).toBeInTheDocument();
    expect(mockForYou).toHaveBeenCalledTimes(1);
  });

  it("refetches a saved snapshot whose seed count was 0", async () => {
    sessionStorage.setItem("cinedb_recommendations", JSON.stringify({
      sections: [], personalizedSections: [],
      followedSections: [section("f", "Newbie")], seedCount: 0,
      scrollY: 0, ts: Date.now(), complete: true,
    }));
    answer(5);
    renderPage();
    expect(await screen.findByText("Recommendations based on 5 titles you've watched or rated")).toBeInTheDocument();
    expect(mockForYou).toHaveBeenCalledTimes(1);
  });
});

describe("New from sections on a return visit", () => {
  const save = () => sessionStorage.setItem("cinedb_recommendations", JSON.stringify({
    sections: [section("a", "Kept Pick")], personalizedSections: [],
    followedSections: [section("f", "Unfollowed Film")], seedCount: 3,
    scrollY: 0, ts: Date.now(), complete: true,
  }));

  it("are asked again, and the computed groups aren't", async () => {
    save();
    mockFollowed.mockResolvedValue({ data: [] });
    renderPage();
    await waitFor(() => expect(screen.queryByText("Unfollowed Film")).toBeNull());
    expect(screen.getByText("Kept Pick")).toBeInTheDocument();
    expect(mockFollowed).toHaveBeenCalledTimes(1);
    expect(mockForYou).not.toHaveBeenCalled();
    expect(mockPersonalized).not.toHaveBeenCalled();
  });

  it("stay for a person the server couldn't look up, and go for one no longer followed", async () => {
    sessionStorage.setItem("cinedb_recommendations", JSON.stringify({
      sections: [section("a", "Kept Pick")], personalizedSections: [],
      followedSections: [section("follow-1", "Saved Film"), section("follow-2", "Unfollowed Film")], seedCount: 3,
      scrollY: 0, ts: Date.now(), complete: true,
    }));
    mockFollowed.mockResolvedValue({ data: [
      { key: "follow-1", label: "New from A", items: [], unavailable: true },
      { key: "follow-3", label: "New from C", items: [], unavailable: true },
    ] });
    renderPage();
    await waitFor(() => expect(screen.queryByText("Unfollowed Film")).toBeNull());
    expect(screen.getByText("Saved Film")).toBeInTheDocument();
    expect(screen.queryByText("New from C")).toBeNull();
  });

  it("stay as saved when asking fails", async () => {
    save();
    mockFollowed.mockRejectedValue(new Error("offline"));
    renderPage();
    await waitFor(() => expect(mockFollowed).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText("Unfollowed Film")).toBeInTheDocument();
  });
});

// write-feedback: card buttons run the action they show, never a toggle.
describe("card writes", () => {
  const readyWith = (title: string) => {
      mockForYou.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [section("a", title)] } });
    mockPersonalized.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [] } });
    mockFollowed.mockResolvedValue({ data: [] });
  };

  it("Add to watchlist adds, never toggles", async () => {
    readyWith("Se7en");
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Add to watchlist: Se7en" }));
    await waitFor(() => expect(mockWatchlist.add).toHaveBeenCalledTimes(1));
    expect(mockWatchlist.remove).not.toHaveBeenCalled();
  });

  it("confirming Mark as watched adds, never unmarks", async () => {
    readyWith("Se7en");
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Mark as watched: Se7en" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm watched" }));
    await waitFor(() => expect(mockWatched.add).toHaveBeenCalledWith(expect.objectContaining({ id: 1, runtimeMinutes: 120 })));
    expect(mockWatched.remove).not.toHaveBeenCalled();
    expect(mockWatched.toggle).not.toHaveBeenCalled();
  });
});

// dismiss-recommendations: Don't recommend hides a card once the server has
// it, with Undo; followed-people cards never offer it.
describe("Don't recommend", () => {
  const twoCards = () => {
    mockForYou.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [{
      key: "a", label: "Because of a",
      items: [
        { id: 1, type: "movie", title: "Se7en", posterPath: null, voteAverage: 7 },
        { id: 2, type: "movie", title: "Zodiac", posterPath: null, voteAverage: 7 },
      ],
    }] } });
    mockPersonalized.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [] } });
    mockFollowed.mockResolvedValue({ data: [{ key: "f", label: "New from Someone", items: [
      { id: 3, type: "movie", title: "Newbie", posterPath: null, voteAverage: 7 },
    ] }] });
  };

  it("hides the card after the server accepted it, and Undo brings it back", async () => {
    twoCards();
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Don't recommend: Se7en" }));
    await waitFor(() => expect(screen.queryByText("Se7en")).toBeNull());
    expect(mockDismissed.dismiss).toHaveBeenCalledWith(1, "movie", "Se7en");
    expect(screen.getByText("Zodiac")).toBeInTheDocument();
    const [message, , undo] = mockToast.showUndo.mock.calls[0];
    expect(message).toBe("Won't be recommended: Se7en");
    undo();
    expect(await screen.findByText("Se7en")).toBeInTheDocument();
    expect(mockDismissed.undismiss).toHaveBeenCalledWith(1, "movie");
  });

  it("keeps the card and reports a failure", async () => {
    twoCards();
    mockDismissed.dismiss.mockRejectedValue(new Error("down"));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Don't recommend: Se7en" }));
    await waitFor(() => expect(mockToast.showError).toHaveBeenCalled());
    expect(screen.getByText("Se7en")).toBeInTheDocument();
    expect(mockToast.showUndo).not.toHaveBeenCalled();
  });

  it("isn't offered on followed-people cards", async () => {
    twoCards();
    renderPage();
    expect(await screen.findByText("Newbie")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Don't recommend: Newbie" })).toBeNull();
  });

  it("lists hidden titles when opened, and Show again undoes one", async () => {
    twoCards();
    mockDismissed.dismissed = [{ id: 9, mediaId: 77, mediaType: "tv", title: "Gone", dismissedAt: "2026-01-01T00:00:00Z" }];
    renderPage();
    await screen.findByText("Se7en");
    expect(mockDismissed.request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Hidden from For You"));
    expect(mockDismissed.request).toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Show again: Gone" }));
    await waitFor(() => expect(mockDismissed.undismiss).toHaveBeenCalledWith(77, "tv"));
  });
});

// rotate-rec-sections: a section shows 12 cards at a time; "Show others"
// moves to the next 12 and wraps; filters and dismissals work on the whole.
describe("Show others", () => {
  const items = (n: number, type: "movie" | "tv" = "movie") =>
    Array.from({ length: n }, (_, i) => ({ id: i + 1, type, title: `Title ${i + 1}`, posterPath: null, voteAverage: 7 }));
  const answer = (sectionItems: ReturnType<typeof items>) => {
    mockForYou.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [
      { key: "a", label: "Because of a", items: sectionItems },
    ] } });
    mockPersonalized.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [] } });
    mockFollowed.mockResolvedValue({ data: [] });
  };
  const showOthers = () => screen.getByRole("button", { name: "Show others: Because of a" });

  it("shows 12, then the next ones, then wraps to the first", async () => {
    answer(items(20));
    renderPage();
    expect(await screen.findByText("Title 12")).toBeInTheDocument();
    expect(screen.queryByText("Title 13")).toBeNull();
    fireEvent.click(showOthers());
    expect(screen.getByText("Title 20")).toBeInTheDocument();
    expect(screen.queryByText("Title 1")).toBeNull();
    fireEvent.click(showOthers());
    expect(screen.getByText("Title 1")).toBeInTheDocument();
    expect(screen.queryByText("Title 13")).toBeNull();
  });

  it("offers no button for 12 or fewer", async () => {
    answer(items(12));
    renderPage();
    expect(await screen.findByText("Title 12")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Show others/ })).toBeNull();
  });

  it("searches the whole section, not only the cards on screen", async () => {
    answer(items(20));
    renderPage();
    await screen.findByText("Title 12");
    fireEvent.change(screen.getByPlaceholderText("Search title…"), { target: { value: "Title 17" } });
    expect(await screen.findByText("Title 17")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Show others/ })).toBeNull();
  });

  // accent-insensitive-search: a query without accents finds an accented title.
  it("matches a title regardless of accents", async () => {
    answer([...items(3), { id: 99, type: "movie", title: "Pokémon: The First Movie", posterPath: null, voteAverage: 7 }]);
    renderPage();
    await screen.findByText("Title 1");
    fireEvent.change(screen.getByPlaceholderText("Search title…"), { target: { value: "pokemon" } });
    expect(await screen.findByText("Pokémon: The First Movie")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Title 1")).toBeNull());
  });

  it("refills the window from the rest after a dismissal", async () => {
    answer(items(20));
    renderPage();
    // By label: a role query over this many cards outlasts the test timeout.
    fireEvent.click(await screen.findByLabelText("Don't recommend: Title 3"));
    await waitFor(() => expect(screen.queryByText("Title 3")).toBeNull());
    expect(screen.getByText("Title 13")).toBeInTheDocument();
  });
});

it.each([
  ["watched", "Unmark watched: Se7en", "Removed from watched: Se7en"],
  ["watchlist", "Remove from watchlist: Se7en", "Removed from watchlist: Se7en"],
])("offers Undo after an instant %s removal", async (_kind, button, message) => {
  mockForYou.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [section("a", "Se7en")] } });
  mockPersonalized.mockResolvedValue({ data: { seedCount: 1, status: "ready", sections: [] } });
  mockFollowed.mockResolvedValue({ data: [] });
  mockWatched.isWatched.mockReturnValue(true);
  mockWatchlist.isIn.mockReturnValue(true);
  mockWatched.remove.mockResolvedValue({ id: 1, type: "movie" });
  mockWatchlist.remove.mockResolvedValue({ id: 1, type: "movie" });
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: button }));
  await waitFor(() => expect(mockToast.showUndo).toHaveBeenCalledWith(message, "movie-1", expect.any(Function)));
});
