import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { fetchStats, type StatsData } from "../../api/userApi";
import StatsPage from "../StatsPage";

// library-runtimes: Hours Watched says how many titles it leaves out.

jest.mock("../../api/userApi", () => ({ __esModule: true, fetchStats: jest.fn() }));

const stats: Partial<StatsData> = {
  totalWatched: 100, rewatchCount: 0, moviesCount: 100, tvCount: 0, totalRatings: 0, avgUserRating: 0, avgTmdbRating: 7.2,
  ratingDistribution: [], monthlyActivity: [], topGenres: [], languageBreakdown: [], decadeBreakdown: [],
  dailyActivity: [], topRatedItems: [], recentItems: [], totalRuntimeMinutes: 10560, platformBreakdown: [],
  ratingByGenre: [], reviewsWritten: 0, listsCount: 0, listsItemsCount: 0, watchlistTotal: 0, watchlistUnwatched: 0,
  ratingHabits: { count: 0, minCount: 5, unratedCount: 0, avgOffset: null, contrarianScore: null, guiltyPleasures: [], notForYou: [] },
  metadataPending: 0, tmdbBudgetSpent: false,
};

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

async function renderWith(runtimeMissing: number | undefined) {
  (fetchStats as jest.Mock).mockResolvedValue({ data: { ...stats, runtimeMissing } });
  render(<MemoryRouter><StatsPage /></MemoryRouter>);
  await screen.findByText("Hours Watched");
}

it.each([[12, "12 titles not counted"], [1, "1 title not counted"]])(
  "says that %d watched titles have no runtime", async (missing, text) => {
    await renderWith(missing);
    expect(screen.getByText(text)).toBeInTheDocument();
  },
);

it.each([0, undefined])("says nothing when %s are missing", async (missing) => {
  await renderWith(missing);
  expect(screen.queryByText(/not counted/)).not.toBeInTheDocument();
});

it("shows rewatches beside the titles, and counts viewings left out", async () => {
  (fetchStats as jest.Mock).mockResolvedValue({ data: { ...stats, rewatchCount: 4, runtimeMissing: 2 } });
  render(<MemoryRouter><StatsPage /></MemoryRouter>);
  expect(await screen.findByText("plus 4 rewatches")).toBeInTheDocument();
  expect(screen.getByText("2 viewings not counted")).toBeInTheDocument();
});

it("says nothing about rewatches when there are none", async () => {
  await renderWith(0);
  expect(screen.queryByText(/rewatch/)).not.toBeInTheDocument();
});
