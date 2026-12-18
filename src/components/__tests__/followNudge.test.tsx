import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import MovieDetails from "../MovieDetails";
import { FollowedPeopleContext, type FollowedPeopleContextType } from "../../context/FollowedPeopleContext";
import type { FollowedPersonEntry } from "../../api/userApi";
import type { TMDBMovieDetail } from "../../types";

// follow-nudge: a saved rating of 9 or more on a detail page offers to follow
// the director and lead, with matching scopes, never over an unknown follow state.

jest.setTimeout(30_000);

const mockApp = { isInWatchlist: jest.fn(), getRating: jest.fn(), setRating: jest.fn(), removeRating: jest.fn() };
// Rating writes go through useRateTitle, which reads the ratings context.
jest.mock("../../context/RatingsContext", () => ({
  useRatingsContext: () => ({ get: mockApp.getRating, set: mockApp.setRating, remove: mockApp.removeRating }),
}));
jest.mock("../../context/WatchlistContext", () => ({
  useWatchlistContext: () => ({ isIn: mockApp.isInWatchlist, add: jest.fn(), remove: jest.fn() }),
  WatchlistContext: jest.requireActual("react").createContext(null),
}));
jest.mock("../../context/WatchedContext", () => ({
  useWatchedContext: () => ({ isWatched: () => false, add: jest.fn(), remove: jest.fn() }),
  WatchedContext: jest.requireActual("react").createContext(null),
}));
const mockToast = { showSuccess: jest.fn(), showError: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));
jest.mock("../../hooks/useActionIconColor", () => ({ useActionIconColor: () => "black" }));
jest.mock("../../hooks/useRegion", () => ({ useRegion: () => "US" }));
jest.mock("../WatchProviders", () => ({ WatchProviders: () => null }));
jest.mock("../MediaCardGrid", () => ({ MediaCardGrid: () => null }));
jest.mock("../ReviewsSection", () => ({ ReviewsSection: () => null }));
jest.mock("../TrailerEmbed", () => ({ TrailerEmbed: () => null }));
jest.mock("../MarkWatchedModal", () => ({ MarkWatchedModal: () => null }));
jest.mock("../AddToListModal", () => ({ AddToListModal: () => null }));
// A stand-in rating dialog: one button per score, calling onSave like the real one.
jest.mock("../watchlist/RatingModal", () => ({
  RatingModal: ({ onSave, onClose }: { onSave: (r: number, rev: string) => Promise<void>; onClose: () => void }) => (
    <div role="dialog" aria-label="Rate">
      {[8, 9, 10].map((r) => (
        <button key={r} onClick={() => { onSave(r, "").then(onClose, () => {}); }}>Save {r}</button>
      ))}
    </div>
  ),
}));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

const movie = {
  id: 550, title: "Fight Club", poster_path: null, backdrop_path: null, vote_average: 8.4, genres: [],
  overview: "", release_date: "1999-10-15",
  credits: {
    cast: [{ id: 287, name: "Brad Pitt", character: "Tyler", profile_path: null, order: 0 }],
    crew: [{ id: 7467, name: "David Fincher", job: "Director", department: "Directing", profile_path: null }],
  },
} as unknown as TMDBMovieDetail;

let follows: FollowedPersonEntry[];
let followState: Partial<FollowedPeopleContextType>;
const mockFollow = jest.fn();

function Page() {
  const value = {
    followed: follows, loading: false, error: false, changes: 0,
    retry: () => undefined, reload: () => undefined, request: () => undefined,
    isFollowing: (id: number) => follows.some((f) => f.personId === id),
    follow: mockFollow, unfollow: async () => undefined, setScope: async () => undefined,
    ...followState,
  } as FollowedPeopleContextType;
  return (
    <TestRouter>
      <FollowedPeopleContext.Provider value={value}>
        <MovieDetails movie={movie} />
      </FollowedPeopleContext.Provider>
    </TestRouter>
  );
}

async function rate(score: number) {
  fireEvent.click(screen.getByRole("button", { name: "Rate this movie" }));
  fireEvent.click(screen.getByRole("button", { name: `Save ${score}` }));
  await act(() => Promise.resolve());
}

beforeEach(() => {
  jest.clearAllMocks();
  follows = [];
  followState = {};
  mockApp.isInWatchlist.mockReturnValue(false);
  mockApp.getRating.mockReturnValue(undefined);
  mockApp.setRating.mockResolvedValue(undefined);
  mockFollow.mockImplementation(async (personId: number, name: string, profilePath: string | null, scope: string) => {
    follows = [...follows, { id: personId, personId, name, profilePath, followedAt: "", scope } as FollowedPersonEntry];
  });
});

describe("follow nudge", () => {
  it("offers the director and the lead after a 9", async () => {
    render(<Page />);
    await rate(9);
    expect(screen.getByRole("button", { name: "Follow David Fincher" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Follow Brad Pitt" })).toBeInTheDocument();
  });

  it("no offer after an 8", async () => {
    render(<Page />);
    await rate(8);
    expect(screen.queryByText("Want more from the people behind it?")).toBeNull();
  });

  it("no offer when the save fails", async () => {
    mockApp.setRating.mockRejectedValue(new Error("down"));
    render(<Page />);
    await rate(10);
    expect(screen.queryByText("Want more from the people behind it?")).toBeNull();
  });

  it("leaves out people already followed", async () => {
    follows = [{ id: 1, personId: 7467, name: "David Fincher", profilePath: null, followedAt: "", scope: "all" }];
    render(<Page />);
    await rate(10);
    expect(screen.queryByRole("button", { name: "Follow David Fincher" })).toBeNull();
    expect(screen.getByRole("button", { name: "Follow Brad Pitt" })).toBeInTheDocument();
  });

  it("follows the director with directing_writing and the lead with acting", async () => {
    const view = render(<Page />);
    await rate(9);
    fireEvent.click(screen.getByRole("button", { name: "Follow David Fincher" }));
    await act(() => Promise.resolve());
    expect(mockFollow).toHaveBeenCalledWith(7467, "David Fincher", null, "directing_writing");
    view.rerender(<Page />);
    expect(screen.queryByRole("button", { name: "Follow David Fincher" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Follow Brad Pitt" }));
    await act(() => Promise.resolve());
    expect(mockFollow).toHaveBeenCalledWith(287, "Brad Pitt", null, "acting");
    view.rerender(<Page />);
    expect(screen.queryByText("Want more from the people behind it?")).toBeNull(); // nobody left
  });

  it("a failed follow is reported and keeps the person offered", async () => {
    mockFollow.mockRejectedValue(new Error("down"));
    render(<Page />);
    await rate(9);
    fireEvent.click(screen.getByRole("button", { name: "Follow David Fincher" }));
    await act(() => Promise.resolve());
    await waitFor(() => expect(mockToast.showError).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "Follow David Fincher" })).toBeInTheDocument();
  });

  it("shows no Follow buttons while the follow list loads, and nothing if it failed", async () => {
    followState = { loading: true };
    const view = render(<Page />);
    await rate(9);
    expect(screen.getByText("Checking who you follow…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Follow / })).toBeNull();

    followState = { error: true };
    view.rerender(<Page />);
    expect(screen.queryByText("Want more from the people behind it?")).toBeNull();
  });

  it("Not now lasts through a re-rate", async () => {
    render(<Page />);
    await rate(9);
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByText("Want more from the people behind it?")).toBeNull();
    await rate(10);
    expect(screen.queryByText("Want more from the people behind it?")).toBeNull();
  });
});
