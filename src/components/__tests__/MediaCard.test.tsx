import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import MediaCard from "../MediaCard";
import type { MediaSummary } from "../../utils/mediaSummary";
import { RatingsContext } from "../../context/RatingsContext";
import type { RatingEntry } from "../../types";

// merge-media-cards: one card for movies and TV, same links and labels as the
// two cards it replaced.

const mockIsWatched = jest.fn(() => false);
const mockIsIn = jest.fn(() => false);
const mockWatched = { add: jest.fn(async () => undefined), remove: jest.fn(async () => undefined) };
const mockWatchlist = { add: jest.fn(async () => undefined), remove: jest.fn(async () => undefined) };
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: () => ({ isWatched: mockIsWatched, ...mockWatched }) }));
jest.mock("../../context/WatchlistContext", () => ({ useWatchlistContext: () => ({ isIn: mockIsIn, ...mockWatchlist }) }));
jest.mock("../../hooks/useActionIconColor", () => ({ useActionIconColor: () => "currentColor" }));
jest.mock("../../hooks/useToast", () => ({ useToast: () => ({ showSuccess: () => undefined, showError: () => undefined }) }));
jest.mock("../MarkWatchedModal", () => ({
  MarkWatchedModal: ({ open, mediaId, mediaType }: { open: boolean; mediaId: number; mediaType: string }) =>
    <>
      <span data-testid="mark-watched-mounted" />
      {open ? <div data-testid="mark-watched">{`${mediaType}:${mediaId}`}</div> : null}
    </>,
}));

afterEach(() => {
  mockIsWatched.mockReturnValue(false);
  mockIsIn.mockReturnValue(false);
  jest.clearAllMocks();
});

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

const MOVIE: MediaSummary = { id: 550, type: "movie", title: "Fight Club", posterPath: "/fc.jpg", voteAverage: 8.4, year: "1999" };
const SHOW: MediaSummary = { id: 1396, type: "tv", title: "Breaking Bad", posterPath: null, voteAverage: 8.9, year: null };

function renderCard(item: MediaSummary, onKnowMore = jest.fn()) {
  render(
    <TestRouter>
      <MediaCard {...item} onKnowMore={onKnowMore} />
    </TestRouter>,
  );
}

const poster = (title: string) => within(screen.getByRole("link", { name: title }));

it.each([
  { item: MOVIE, href: "/movie/550" },
  { item: SHOW, href: "/tv/1396" },
])("links the poster to $href", ({ item, href }) => {
  renderCard(item);
  expect(screen.getByRole("link", { name: item.title })).toHaveAttribute("href", href);
});

it.each([MOVIE, SHOW])("names $title in every action button", (item) => {
  const onKnowMore = jest.fn();
  renderCard(item, onKnowMore);
  expect(screen.getByRole("button", { name: `Mark as watched: ${item.title}` })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: `Add to watchlist: ${item.title}` })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: `Details for ${item.title}` }));
  expect(onKnowMore).toHaveBeenCalledWith(item.id, item.type);
});

it("names the unmark and remove actions once the title is in both lists", () => {
  mockIsWatched.mockReturnValue(true);
  mockIsIn.mockReturnValue(true);
  renderCard(SHOW);
  expect(screen.getByRole("button", { name: "Unmark watched: Breaking Bad" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Remove from watchlist: Breaking Bad" })).toBeInTheDocument();
});

it.each([MOVIE, SHOW])("opens Mark as Watched for $type $id", (item) => {
  renderCard(item);
  fireEvent.click(screen.getByRole("button", { name: `Mark as watched: ${item.title}` }));
  expect(screen.getByTestId("mark-watched")).toHaveTextContent(`${item.type}:${item.id}`);
});

it("shows the placeholder without a poster", () => {
  renderCard(SHOW);
  // The words come from CSS (App.css), so they aren't text the link's name lacks.
  expect(screen.getByRole("link", { name: "Breaking Bad" })).toContainHTML("poster-placeholder-empty");
  expect(screen.queryByText("No Image")).toBeNull();
  expect(poster("Breaking Bad").queryByRole("presentation")).toBeNull();
});

it("shows the poster image when there is one", () => {
  renderCard(MOVIE);
  expect(poster("Fight Club").getByRole("presentation")).toHaveAttribute("src", expect.stringContaining("/fc.jpg"));
  expect(poster("Fight Club").getByRole("presentation")).toHaveClass("movie-poster-img");
  expect(screen.getByRole("link", { name: "Fight Club" })).not.toContainHTML("poster-placeholder-empty");
});

// Explicit add/remove: a card never flips a title the other way than it says.
it("unmarks with remove, never an add", async () => {
  mockIsWatched.mockReturnValue(true);
  renderCard(MOVIE);
  fireEvent.click(screen.getByRole("button", { name: "Unmark watched: Fight Club" }));
  await waitFor(() => expect(mockWatched.remove).toHaveBeenCalledWith(550, "movie"));
  expect(mockWatched.add).not.toHaveBeenCalled();
});

it.each([
  { inList: false, call: "add" as const },
  { inList: true, call: "remove" as const },
])("watchlist button calls $call when inList is $inList", async ({ inList, call }) => {
  mockIsIn.mockReturnValue(inList);
  renderCard(SHOW);
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`watchlist: Breaking Bad$`) }));
  await waitFor(() => expect(mockWatchlist[call]).toHaveBeenCalledTimes(1));
  expect(mockWatchlist[call === "add" ? "remove" : "add"]).not.toHaveBeenCalled();
});

// fix-components-sweep-f4: a grid of hundreds of cards carried hundreds of idle dialogs.
it("mounts its Mark as Watched dialog only once it is opened", () => {
  renderCard(MOVIE);
  expect(screen.queryByTestId("mark-watched-mounted")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: `Mark as watched: ${MOVIE.title}` }));
  expect(screen.getByTestId("mark-watched")).toHaveTextContent("movie:550");
});

// card-year-and-score: media-cards "A card shows the release year" and
// "A card shows the user's own score".
describe("year and your score", () => {
  type RatingsValue = NonNullable<React.ContextType<typeof RatingsContext>>;
  const ratingsWith = (score: number | null): RatingsValue => ({
    get: (id: number, type: string): RatingEntry | null => (score == null || id !== 550 || type !== "movie" ? null : {
      id: 550, type: "movie", title: "Fight Club", userRating: score, review: "", ratedAt: "2026-01-01T00:00:00Z",
    }),
  }) as unknown as RatingsValue;
  const card = (item: MediaSummary, score: number | null) => (
    <TestRouter>
      <RatingsContext.Provider value={ratingsWith(score)}>
        <MediaCard {...item} onKnowMore={jest.fn()} />
      </RatingsContext.Provider>
    </TestRouter>
  );

  it("shows the year, and the user's score named as theirs", () => {
    render(card(MOVIE, 8));
    expect(screen.getByText("1999")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Your rating: 8" })).toHaveTextContent("You 8");
  });

  it("shows neither without a date or a rating, and keeps the line", () => {
    render(card(SHOW, null));
    expect(screen.queryByRole("img", { name: /^Your rating/ })).toBeNull();
    // The empty line holds a non-breaking space, so its height stays.
    expect(screen.getByText((_, el) => el?.tagName === "DIV" && el.textContent === "\u00a0")).toBeInTheDocument();
  });

  it("follows a rating change without remounting", () => {
    const { rerender } = render(card(MOVIE, 8));
    rerender(card(MOVIE, 6));
    expect(screen.getByRole("img", { name: "Your rating: 6" })).toBeInTheDocument();
    rerender(card(MOVIE, null));
    expect(screen.queryByRole("img", { name: /^Your rating/ })).toBeNull();
  });

  it("shows no mark outside a ratings provider", () => {
    renderCard(MOVIE);
    expect(screen.getByText("1999")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /^Your rating/ })).toBeNull();
  });
});
