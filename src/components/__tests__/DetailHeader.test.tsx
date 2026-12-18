import type { ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import { DetailHeader } from "../DetailHeader";
import type { TitleActions, TitleSummary } from "../../hooks/useTitleActions";

// shared-detail-header: movie and TV pages offer the same title actions, in
// the same order (title-details "Movie and TV pages offer the same title actions").

jest.setTimeout(20_000);

jest.mock("../../hooks/useActionIconColor", () => ({ useActionIconColor: () => "black" }));
jest.mock("../DidNotFinishButton", () => ({ DidNotFinishButton: () => <button>Didn't finish</button> }));
jest.mock("../FollowNudge", () => ({ FollowNudge: () => <div>follow nudge</div> }));
// The header mounts its dialogs too; they are closed here and need their own providers.
jest.mock("../watchlist/RatingModal", () => ({ RatingModal: () => null }));
jest.mock("../AddToListModal", () => ({ AddToListModal: () => null }));
jest.mock("../MarkWatchedModal", () => ({ MarkWatchedModal: () => null }));

// antd's Row reads breakpoints through matchMedia, which jsdom lacks.
beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

function fakeActions(summary: TitleSummary, over: Partial<TitleActions> = {}): TitleActions {
  return {
    summary, inWatchlist: true, watchedLoaded: true, watched: false, myRating: null,
    onWatchlistClick: jest.fn(), onWatchedClick: jest.fn(),
    openRating: jest.fn(), openList: jest.fn(), openMarkWatched: jest.fn(),
    ratingOpen: false, closeRating: jest.fn(), listOpen: false, closeList: jest.fn(),
    markWatchedOpen: false, closeMarkWatched: jest.fn(), confirmMarkWatched: jest.fn(),
    saveRating: jest.fn(), removeRating: jest.fn(), showNudge: false, dismissNudge: jest.fn(),
    ...over,
  };
}

const MOVIE: TitleSummary = { id: 550, type: "movie", title: "Fight Club", posterPath: null, backdropPath: null, voteAverage: 8.4 };
const SHOW: TitleSummary = { id: 1396, type: "tv", title: "Breaking Bad", posterPath: null, backdropPath: null, voteAverage: 8.9 };

function renderHeader(actions: TitleActions, extraActions?: ReactNode) {
  return render(
    <TestRouter>
      <DetailHeader actions={actions} nudgeCandidates={() => []} extraActions={extraActions} />
    </TestRouter>,
  );
}

// The buttons after Back, in order, by name ("plus Add to List": antd icons join the name).
const actionNames = () =>
  screen.getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent ?? "").slice(1);

it("shows the same actions in the same order for a movie and a show", () => {
  const { unmount } = renderHeader(fakeActions(MOVIE));
  const movie = actionNames();
  unmount();
  renderHeader(fakeActions(SHOW));
  const show = actionNames();
  expect(movie).toEqual(["Remove from watchlist", "Mark as watched", "Rate this movie", "Add to List", "Didn't finish"]);
  expect(show).toEqual(["Remove from watchlist", "Mark as watched", "Rate this show", "Add to List", "Didn't finish"]);
  // No type-only action given: no extra link.
  expect(screen.queryByRole("link", { name: "Part of the set" })).toBeNull();
});

it("puts a type-only action after the shared ones", () => {
  renderHeader(fakeActions(MOVIE), <a href="/collection/10">Part of the set</a>);
  const didNotFinish = screen.getByRole("button", { name: "Didn't finish" });
  const link = screen.getByRole("link", { name: "Part of the set" });
  expect(didNotFinish.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("shows the score on Rate once rated", () => {
  renderHeader(fakeActions(SHOW, {
    myRating: { id: 1396, type: "tv", title: "Breaking Bad", userRating: 9, review: "", ratedAt: "2026-01-01T00:00:00Z" },
  }));
  expect(screen.getByRole("button", { name: "Rate this show" })).toHaveTextContent("9/10");
});

it("hands the watched and rate clicks to the page's actions", () => {
  const actions = fakeActions(MOVIE);
  renderHeader(actions);
  fireEvent.click(screen.getByRole("button", { name: "Mark as watched" }));
  fireEvent.click(screen.getByRole("button", { name: "Rate this movie" }));
  expect(actions.onWatchedClick).toHaveBeenCalledTimes(1);
  expect(actions.openRating).toHaveBeenCalledTimes(1);
});

it("shows the follow nudge only when the actions say so", () => {
  const { unmount } = renderHeader(fakeActions(MOVIE));
  expect(screen.queryByText("follow nudge")).toBeNull();
  unmount();
  renderHeader(fakeActions(MOVIE, { showNudge: true }));
  expect(screen.getByText("follow nudge")).toBeInTheDocument();
});
