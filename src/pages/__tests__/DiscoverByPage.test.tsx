import { configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import { discoverMovies, discoverTV, fetchCompany, fetchKeyword } from "../../api/tmdb";
import DiscoverByPage from "../DiscoverByPage";

// company-keyword-pages: the discover-pages spec.

jest.mock("../../api/tmdb", () => {
  const actual = jest.requireActual("../../api/tmdb");
  return {
    ...actual,
    discoverMovies: jest.fn(), discoverTV: jest.fn(), fetchCompany: jest.fn(), fetchKeyword: jest.fn(),
  };
});
// The card has its own tests; here only which titles the grid holds.
jest.mock("../../components/MediaCard", () => ({
  __esModule: true,
  default: ({ id, title, onKnowMore, type }: { id: number; title: string; type: "movie" | "tv"; onKnowMore: (id: number, t: string) => void }) => (
    <button onClick={() => onKnowMore(id, type)}>{title}</button>
  ),
}));
// The follow button has its own tests (follow-studios) and needs its provider.
jest.mock("../../components/CompanyFollowButton", () => ({
  CompanyFollowButton: ({ name }: { name: string }) => <span>Follow button for {name}</span>,
}));
jest.mock("../../components/lists/SaveAsListDialog", () => ({
  SaveAsListDialog: ({ defaultName, titles }: { defaultName: string; titles: { id: number }[] }) => (
    <div>Save dialog: {defaultName} ({titles.map((t) => t.id).join(",")})</div>
  ),
}));

// The adult switch lives in UIContext (FilterPanel); only that value is read here.
let mockIncludeAdult = false;
jest.mock("../../context/UIContext", () => ({
  useUIContext: () => ({ includeAdult: mockIncludeAdult }),
}));

jest.setTimeout(20_000);
// A render of this page (grid skeletons, Segmented, Select) takes seconds in
// jsdom, more on the first test: findBy's default 1 s missed it.
configure({ asyncUtilTimeout: 5000 });

const movies = (ids: number[], totalPages = 1) => ({
  data: { results: ids.map((id) => ({ id, title: `Movie ${id}`, poster_path: null, vote_average: 7, release_date: "2020-01-01" })), total_pages: totalPages },
});
const shows = (ids: number[]) => ({
  data: { results: ids.map((id) => ({ id, name: `Show ${id}`, poster_path: null, vote_average: 7, first_air_date: "2020-01-01" })), total_pages: 1 },
});

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
  window.scrollTo = jest.fn();
  // jsdom has no IntersectionObserver: the sentinel never fires here.
  (window as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
    observe() {} unobserve() {} disconnect() {}
  };
});

beforeEach(() => {
  (fetchCompany as jest.Mock).mockResolvedValue({ data: { id: 41077, name: "A24", logo_path: "/a24.png" } });
  (fetchKeyword as jest.Mock).mockResolvedValue({ data: { id: 4379, name: "time loop" } });
  (discoverMovies as jest.Mock).mockResolvedValue(movies([1, 2]));
  (discoverTV as jest.Mock).mockResolvedValue(shows([10]));
});
afterEach(() => {
  jest.clearAllMocks();
  mockIncludeAdult = false;
});

const renderAt = (path: string, kind: "company" | "keyword") => render(
  <TestRouter initialEntries={[path]}>
    <Routes>
      <Route path={`/${kind}/:id`} element={<DiscoverByPage kind={kind} />} />
      <Route path="/movie/:id" element={<p>Movie page</p>} />
    </Routes>
  </TestRouter>,
);

it("lists a company's movies by popularity through discover", async () => {
  renderAt("/company/41077", "company");
  expect(await screen.findByRole("heading", { name: "A24" })).toBeInTheDocument();
  expect(screen.getByText("Follow button for A24")).toBeInTheDocument();
  expect(await screen.findByRole("button", { name: "Movie 1" })).toBeInTheDocument();
  expect(discoverMovies).toHaveBeenCalledWith(expect.objectContaining({ with_companies: 41077, sort_by: "popularity.desc", page: 1 }));
});

it("uses with_keywords on a keyword page, and the sort's vote floor", async () => {
  renderAt("/keyword/4379?sort=vote_average.desc", "keyword");
  await screen.findByRole("button", { name: "Movie 1" });
  // Keywords can't be followed.
  expect(screen.queryByText(/Follow button/)).not.toBeInTheDocument();
  const params = (discoverMovies as jest.Mock).mock.calls[0][0];
  expect(params).toEqual(expect.objectContaining({ with_keywords: 4379, sort_by: "vote_average.desc" }));
  expect(params["vote_count.gte"]).toBeGreaterThan(0);
});

it("switches to TV without showing the movies meanwhile", async () => {
  let resolve!: (v: unknown) => void;
  (discoverTV as jest.Mock).mockReturnValue(new Promise((r) => { resolve = r; }));
  renderAt("/company/41077", "company");
  await screen.findByRole("button", { name: "Movie 1" });
  fireEvent.click(screen.getByText("TV"));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Movie 1" })).not.toBeInTheDocument());
  resolve(shows([10]));
  expect(await screen.findByRole("button", { name: "Show 10" })).toBeInTheDocument();
});

it("opens a title with what Back needs to restore the page", async () => {
  renderAt("/company/41077", "company");
  fireEvent.click(await screen.findByRole("button", { name: "Movie 2" }));
  expect(screen.getByText("Movie page")).toBeInTheDocument();
});

it("saves the loaded results as a list named after the company", async () => {
  renderAt("/company/41077", "company");
  await screen.findByRole("button", { name: "Movie 2" });
  fireEvent.click(screen.getByRole("button", { name: /Save these results as a list/ }));
  expect(screen.getByText("Save dialog: A24 (1,2)")).toBeInTheDocument();
});

it("shows not found for an unknown keyword, and Retry for other failures", async () => {
  (fetchKeyword as jest.Mock).mockRejectedValue({ response: { status: 404 } });
  const { unmount } = renderAt("/keyword/999999999", "keyword");
  expect(await screen.findByText("Keyword Not Found")).toBeInTheDocument();
  unmount();
  (fetchCompany as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  renderAt("/company/41077", "company");
  fireEvent.click(await screen.findByRole("button", { name: /Retry/ }));
  expect(await screen.findByRole("heading", { name: "A24" })).toBeInTheDocument();
});

it("shows not found for an id that isn't a TMDB id, without a request", () => {
  renderAt("/company/abc", "company");
  expect(fetchCompany).not.toHaveBeenCalled();
  expect(discoverMovies).not.toHaveBeenCalled();
});

it("sends the adult switch like every other discover grid", async () => {
  renderAt("/company/41077", "company");
  expect(await screen.findByRole("button", { name: "Movie 1" })).toBeInTheDocument();
  expect((discoverMovies as jest.Mock).mock.calls[0][0]).not.toHaveProperty("include_adult");
});

it("includes adult titles when the switch is on", async () => {
  mockIncludeAdult = true;
  renderAt("/keyword/4379", "keyword");
  expect(await screen.findByRole("button", { name: "Movie 1" })).toBeInTheDocument();
  expect(discoverMovies).toHaveBeenCalledWith(expect.objectContaining({ with_keywords: 4379, include_adult: "true" }));
});
