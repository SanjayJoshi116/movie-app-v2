import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { fetchMovieDetails } from "../../api/tmdb";
import { RewatchesContext } from "../../context/RewatchesContext";
import type { RewatchDTO } from "../../types/domain";
import { RewatchControls } from "../RewatchControls";

// rewatches: logging a later viewing and the list of viewings.

jest.setTimeout(20_000);

jest.mock("../../api/tmdb", () => ({ __esModule: true, fetchMovieDetails: jest.fn(), fetchTVDetails: jest.fn(), fetchProviderList: jest.fn() }));
jest.mock("../../hooks/useMyServices", () => ({ useMyServices: () => ({ services: [] }) }));
const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));
const WATCH = { id: 949, type: "movie", title: "Heat", watchedAt: "2019-05-04T12:00:00Z", watchedTz: "UTC", platform: "Cinema" };
let mockWatchedList: unknown[];
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: () => ({ watchedList: mockWatchedList }) }));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

const log = jest.fn();
const remove = jest.fn();
beforeEach(() => {
  mockWatchedList = [WATCH];
  log.mockResolvedValue(true);
  remove.mockResolvedValue(undefined);
  (fetchMovieDetails as jest.Mock).mockResolvedValue({ data: { runtime: 170, release_date: "1995-12-15", original_language: "en" } });
});

const rewatch = (id: number, watchedAt: string, over: Partial<RewatchDTO> = {}): RewatchDTO => ({
  id, mediaId: 949, mediaType: "movie", watchedAt, watchedTz: "UTC", runtimeMinutes: 170, platform: null, ...over,
});

function open(rewatches: RewatchDTO[] = []) {
  const value = { request: jest.fn(), rewatchesOf: () => rewatches, log, remove };
  render(
    <RewatchesContext.Provider value={value as never}>
      <RewatchControls mediaId={949} mediaType="movie" title="Heat" />
    </RewatchesContext.Provider>,
  );
}

async function saveRewatch() {
  fireEvent.click(screen.getByRole("button", { name: /Log a rewatch$/ }));
  const dialog = await screen.findByRole("dialog", { name: "Log a Rewatch" });
  await waitFor(() => expect(within(dialog).getByLabelText("Runtime (minutes)")).toHaveValue("170"));
  fireEvent.click(within(dialog).getByRole("button", { name: /Log Rewatch/ }));
  await waitFor(() => expect(log).toHaveBeenCalledWith({
    mediaId: 949, mediaType: "movie", watchedAt: undefined, runtimeMinutes: 170, platform: undefined,
  }));
}

it("logs a rewatch through the watched dialog, with its runtime filled in", async () => {
  open();
  expect(screen.queryByRole("button", { name: /Watched/ })).toBeNull();
  await saveRewatch();
  await waitFor(() => expect(mockToast.showSuccess).toHaveBeenCalledWith("Rewatch logged"));
});

it("says when that viewing was already logged", async () => {
  log.mockResolvedValue(false);
  open();
  await saveRewatch();
  await waitFor(() => expect(mockToast.showInfo).toHaveBeenCalledWith("A rewatch is already logged for that day."));
});

it("keeps the dialog open when saving fails", async () => {
  log.mockRejectedValue(new Error("down"));
  open();
  await saveRewatch();
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalledWith("Failed to log the rewatch."));
  expect(screen.getByRole("dialog", { name: "Log a Rewatch" })).toBeInTheDocument();
});

it("lists every viewing on the day of its own zone and removes one rewatch", async () => {
  // 23:30 UTC on 1 March is already 2 March in Tokyo.
  const tokyo = rewatch(7, "2026-03-01T23:30:00Z", { watchedTz: "Asia/Tokyo", platform: "Netflix" });
  open([tokyo, rewatch(5, "2022-08-09T12:00:00Z")]);
  fireEvent.click(screen.getByRole("button", { name: /Watched 3×/ }));
  const dialog = await screen.findByRole("dialog", { name: "Heat: watched 3×" });
  const rows = within(dialog).getAllByRole("listitem").map((li) => li.textContent);
  expect(rows[0]).toMatch(/^02-03-2026.* on Netflix/);
  expect(rows[1]).toMatch(/^09-08-2022/);
  expect(rows[2]).toMatch(/^04-05-2019.* on Cinema \(first watch\)$/);

  // Only the rewatches have Remove.
  const buttons = within(dialog).getAllByRole("button", { name: /^Remove the viewing of/ });
  expect(buttons).toHaveLength(2);
  fireEvent.click(buttons[0]!);
  fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
  await waitFor(() => expect(remove).toHaveBeenCalledWith(tokyo));
  await waitFor(() => expect(mockToast.showSuccess).toHaveBeenCalledWith("Viewing removed"));
});

it("calls the earliest viewing the first watch, also when it was logged later", async () => {
  open([rewatch(5, "2010-08-09T12:00:00Z")]);
  fireEvent.click(screen.getByRole("button", { name: /Watched 2×/ }));
  const dialog = await screen.findByRole("dialog", { name: "Heat: watched 2×" });
  const rows = within(dialog).getAllByRole("listitem");
  expect(rows[0]).not.toHaveTextContent("first watch");
  expect(within(rows[0]!).queryByRole("button")).toBeNull(); // the stored watch goes by unmarking
  expect(rows[1]).toHaveTextContent(/^09-08-2010.*\(first watch\)/);
  expect(within(rows[1]!).getByRole("button", { name: /^Remove the viewing of 09-08-2010/ })).toBeInTheDocument();
});

it("offers nothing for a title that isn't watched", () => {
  mockWatchedList = [];
  open();
  expect(screen.queryByRole("button")).toBeNull();
});

it("says when the rewatches couldn't load, with Retry", () => {
  const retry = jest.fn();
  render(
    <RewatchesContext.Provider value={{ request: jest.fn(), rewatchesOf: () => [], error: true, retry } as never}>
      <RewatchControls mediaId={949} mediaType="movie" title="Heat" />
    </RewatchesContext.Provider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Couldn't load your rewatches. Retry" }));
  expect(retry).toHaveBeenCalledTimes(1);
});
