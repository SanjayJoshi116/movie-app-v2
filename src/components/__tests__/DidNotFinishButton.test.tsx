import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AbandonedContext } from "../../context/AbandonedContext";
import { WatchlistContext } from "../../context/WatchlistContext";
import { DidNotFinishButton } from "../DidNotFinishButton";
import { useToast } from "../../hooks/useToast";

// did-not-finish: the detail pages' shelf action.

jest.mock("../../hooks/useToast", () => {
  const toast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showWarning: jest.fn() };
  return { useToast: () => toast };
});
jest.setTimeout(20_000);

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

const shelf = { abandoned: [] as { id: number; type: string }[], add: jest.fn(), remove: jest.fn() };
const watchlist = { isIn: jest.fn(), remove: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
  shelf.abandoned = [];
  shelf.add.mockResolvedValue(undefined);
  shelf.remove.mockResolvedValue(undefined);
  watchlist.isIn.mockReturnValue(true);
  watchlist.remove.mockResolvedValue(undefined);
});

const renderButton = (watched = false) => render(
  <AbandonedContext.Provider value={shelf as never}>
    <WatchlistContext.Provider value={watchlist as never}>
      <DidNotFinishButton mediaId={550} mediaType="movie" title="Fight Club" posterPath="/fc.jpg" voteAverage={8.4} watched={watched} />
    </WatchlistContext.Provider>
  </AbandonedContext.Provider>,
);

it("isn't offered for a watched title", () => {
  renderButton(true);
  expect(screen.queryByRole("button", { name: /Didn't finish/ })).not.toBeInTheDocument();
});

it("adds the title and takes it off the watchlist when left checked", async () => {
  renderButton();
  fireEvent.click(screen.getByRole("button", { name: /Didn't finish/ }));
  expect(await screen.findByRole("checkbox", { name: "Also remove it from my watchlist" })).toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Add to Didn't finish" }));
  await waitFor(() => expect(watchlist.remove).toHaveBeenCalledWith(550, "movie"));
  expect(shelf.add).toHaveBeenCalledWith({ id: 550, type: "movie", title: "Fight Club", posterPath: "/fc.jpg", voteAverage: 8.4 });
  expect(useToast().showSuccess).toHaveBeenCalledWith("Added to Didn't finish and removed from your watchlist");
});

it("keeps the watchlist entry when unchecked", async () => {
  renderButton();
  fireEvent.click(screen.getByRole("button", { name: /Didn't finish/ }));
  fireEvent.click(await screen.findByRole("checkbox", { name: "Also remove it from my watchlist" }));
  fireEvent.click(screen.getByRole("button", { name: "Add to Didn't finish" }));
  await waitFor(() => expect(useToast().showSuccess).toHaveBeenCalledWith("Added to Didn't finish"));
  expect(watchlist.remove).not.toHaveBeenCalled();
});

it("reports a refused add and stays open", async () => {
  shelf.add.mockRejectedValueOnce(new Error("no"));
  renderButton();
  fireEvent.click(screen.getByRole("button", { name: /Didn't finish/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Add to Didn't finish" }));
  await waitFor(() => expect(useToast().showError).toHaveBeenCalledWith("Failed to add to Didn't finish."));
  expect(screen.getByRole("button", { name: "Add to Didn't finish" })).toBeInTheDocument();
});

it("offers removal for a shelf title", async () => {
  shelf.abandoned = [{ id: 550, type: "movie" }];
  renderButton();
  fireEvent.click(screen.getByRole("button", { name: /Remove from Didn't finish/ }));
  await waitFor(() => expect(shelf.remove).toHaveBeenCalledWith(550, "movie"));
});
