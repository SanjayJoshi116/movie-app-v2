import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import { fetchUpNext, type UpNextItem } from "../../api/userApi";
import { notifyEpisodeProgressChanged } from "../../hooks/useEpisodeProgress";
import UpNextPage from "../UpNextPage";

// up-next: the page's groups, Check again, and its load states.

jest.setTimeout(20_000);

let mockGeneration = 1;
jest.mock("../../api/userApi", () => ({
  currentSessionGeneration: () => mockGeneration,
  isCurrentSession: (gen: number) => gen === mockGeneration,
  fetchUpNext: jest.fn(),
}));
const mockShowError = jest.fn();
jest.mock("../../hooks/useToast", () => ({ useToast: () => ({ showError: mockShowError }) }));

const mockFetch = fetchUpNext as jest.Mock;

const show = (id: number, over: Partial<UpNextItem> = {}): UpNextItem => ({
  id, title: `Show ${id}`, posterPath: null, season: 2, episode: 5, updatedAt: "2026-12-01T00:00:00Z",
  status: "behind", behind: 4, next: null, ended: false, ...over,
});
const UNCHECKED = { status: "unchecked", behind: null, title: "" } as const;
const answer = (items: UpNextItem[], pending = 0) => ({ data: { items, pending } });

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => { mockGeneration = 1; });

const renderPage = () => render(<TestRouter><UpNextPage /></TestRouter>);
const group = (name: string) => screen.findByRole("region", { name });

it("groups the shows, each with its episode and status", async () => {
  mockFetch.mockResolvedValue(answer([
    show(1), show(2, { status: "stalled", behind: null }),
    show(3, { status: "caught_up", behind: 0, next: { season: 2, episode: 6, date: "2099-01-14" } }),
    show(4, { status: "caught_up", behind: 0, ended: true }), show(5, UNCHECKED), show(6, { behind: 1 }),
    show(7, { status: "unknown", behind: null, next: { season: 3, episode: 1, date: "2099-01-14" } }),
  ], 1));
  renderPage();
  const behind = within(await group("Behind")).getAllByRole("link");
  expect(behind.map((l) => l.getAttribute("href"))).toEqual(["/tv/1", "/tv/6"]);
  expect(behind[0]).toHaveTextContent("Show 1S2 E5, 4 more episodes aired");
  expect(behind[1]).toHaveTextContent("S2 E5, 1 more episode aired");
  const caughtUp = within(await group("On the latest episode"));
  expect(caughtUp.getByText("S2 E5, S2 E6 on 14-01-2099")).toBeInTheDocument();
  expect(caughtUp.getByText("S2 E5, show has ended")).toBeInTheDocument();
  expect(within(await group("Stalled")).getByText("S2 E5, more episodes aired")).toBeInTheDocument();
  expect(within(await group("Other shows")).getByText("S2 E5, S3 E1 on 14-01-2099")).toBeInTheDocument();
  const unchecked = within(await group("Not checked yet"));
  expect(unchecked.getByText("Untitled (#5)")).toBeInTheDocument();
  expect(unchecked.getByText("S2 E5")).toBeInTheDocument();
});

it("shows no empty group, and no Check again when nothing is waiting", async () => {
  mockFetch.mockResolvedValue(answer([show(1), show(2, { status: "unknown", behind: null, title: "" })]));
  renderPage();
  await group("Behind");
  expect(screen.queryByRole("region", { name: "On the latest episode" })).toBeNull();
  expect(screen.queryByRole("region", { name: "Stalled" })).toBeNull();
  // Checked, but TMDB doesn't know it: asking again wouldn't help.
  expect(screen.getByRole("region", { name: "Other shows" })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Not checked yet" })).toBeNull();
  expect(screen.queryByRole("button", { name: /Check again/ })).toBeNull();
});

it("Check again keeps the list on screen and moves checked shows", async () => {
  mockFetch.mockResolvedValueOnce(answer([show(1), show(2, UNCHECKED)], 1));
  renderPage();
  await group("Behind");
  let resolve: (v: unknown) => void = () => {};
  mockFetch.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
  fireEvent.click(screen.getByRole("button", { name: /Check again$/ }));
  expect(screen.getByText("Show 1")).toBeInTheDocument();
  await act(async () => resolve(answer([show(1), show(2)])));
  expect(within(await group("Behind")).getAllByRole("link")).toHaveLength(2);
  expect(screen.queryByRole("region", { name: "Not checked yet" })).toBeNull();
});

it("a failed Check again says so and keeps the list", async () => {
  mockFetch.mockResolvedValueOnce(answer([show(1), show(2, UNCHECKED)], 1)).mockRejectedValueOnce(new Error("down"));
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: /Check again$/ }));
  await waitFor(() => expect(mockShowError).toHaveBeenCalledTimes(1));
  expect(screen.getByText("Show 1")).toBeInTheDocument();
});

it("reloads when progress changes elsewhere (library cleared, another tab)", async () => {
  mockFetch.mockResolvedValueOnce(answer([show(1)])).mockResolvedValueOnce(answer([]));
  renderPage();
  await group("Behind");
  act(() => notifyEpisodeProgressChanged());
  expect(await screen.findByText(/Track a show's episodes on its page/)).toBeInTheDocument();
  expect(screen.queryByText("Show 1")).toBeNull();
});

it("a failed load shows an error with Retry, not an empty page", async () => {
  mockFetch.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(answer([show(1)]));
  renderPage();
  expect(await screen.findByText("Couldn't load your shows")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Retry$/ }));
  expect(await group("Behind")).toBeInTheDocument();
});

it("says how to start when no show is tracked", async () => {
  mockFetch.mockResolvedValue(answer([]));
  renderPage();
  expect(await screen.findByText(/Track a show's episodes on its page/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Browse TV shows" })).toHaveAttribute("href", "/tv");
});

it("drops an answer that lands after sign-out", async () => {
  let resolve: (v: unknown) => void = () => {};
  mockFetch.mockReturnValue(new Promise((r) => { resolve = r; }));
  renderPage();
  mockGeneration += 1;
  await act(async () => resolve(answer([show(1)])));
  expect(screen.queryByText("Show 1")).toBeNull();
});
