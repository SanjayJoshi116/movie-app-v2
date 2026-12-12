import { fireEvent, render, screen } from "@testing-library/react";
import { expectNoAxeViolations } from "../../testUtils/axe";
import { RatingModal } from "../watchlist/RatingModal";
import { MarkWatchedModal } from "../MarkWatchedModal";
import { AddToListModal } from "../AddToListModal";
import CSVUploadModal from "../CSVUploadModal";
import CSVImportAllModal from "../lists/CSVImportAllModal";
import TmdbImportModal from "../TmdbImportModal";
import KeyboardHelp from "../KeyboardHelp";
import { fetchMovieDetails } from "../../api/tmdb";

// axe-checks: the app's own dialogs, open, scanned for rule violations in
// jsdom (contrast is checked elsewhere; see src/testUtils/axe.ts). The e2e
// scan reaches pages, not dialogs behind a click.

jest.setTimeout(30_000);

jest.mock("../../hooks/useToast", () => ({
  useToast: () => ({ showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showUndo: jest.fn() }),
}));
const mockApp = {
  getRating: jest.fn(), watchlist: [],
  reloadWatched: jest.fn(), reloadWatchlist: jest.fn(), reloadRatings: jest.fn(),
};
jest.mock("../../context/useAppContext", () => ({ useAppContext: () => mockApp }));
const mockLists = {
  lists: [{ id: 7, name: "Weekend", description: "", items: [], createdAt: "2026-01-01T00:00:00Z" }],
  isLoading: false, error: false,
  reloadLists: jest.fn(), addToList: jest.fn(), removeFromList: jest.fn(), isInList: jest.fn(), createList: jest.fn(),
};
jest.mock("../../context/useListsContext", () => ({ useListsContext: () => mockLists }));
jest.mock("../../api/tmdb", () => ({
  __esModule: true, fetchMovieDetails: jest.fn(), fetchTVDetails: jest.fn(), fetchMoviePoster: jest.fn(), fetchTVPoster: jest.fn(),
}));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  mockApp.getRating.mockReturnValue(null);
  mockLists.isInList.mockReturnValue(false);
  (fetchMovieDetails as jest.Mock).mockResolvedValue({ data: { runtime: 139, release_date: "1999-10-15", original_language: "en" } });
});

it("RatingModal", async () => {
  render(
    <RatingModal
      title="Fight Club"
      existing={{ id: 550, type: "movie", title: "Fight Club", userRating: 8, review: "Holds up.", ratedAt: "2026-01-01T00:00:00Z" }}
      onSave={jest.fn()} onRemove={jest.fn()} onClose={jest.fn()}
    />,
  );
  await screen.findByRole("dialog");
  await expectNoAxeViolations();
});

it("MarkWatchedModal", async () => {
  render(<MarkWatchedModal open mediaId={550} mediaType="movie" onCancel={jest.fn()} onConfirm={jest.fn()} />);
  await screen.findByLabelText("Runtime (minutes)");
  await expectNoAxeViolations();
});

it("AddToListModal", async () => {
  render(
    <AddToListModal open onClose={jest.fn()} mediaId={550} mediaType="movie" title="Fight Club" posterPath={null} voteAverage={8.4} />,
  );
  await screen.findByText("Weekend");
  await expectNoAxeViolations();
});

it("CSVUploadModal", async () => {
  render(<CSVUploadModal open onClose={jest.fn()} />);
  await screen.findByRole("dialog");
  await expectNoAxeViolations();
});

it("the backup import dialog", async () => {
  render(<CSVImportAllModal open onClose={jest.fn()} />);
  await screen.findByRole("dialog");
  await expectNoAxeViolations();
});

it("TmdbImportModal", async () => {
  render(<TmdbImportModal open onClose={jest.fn()} />);
  await screen.findByRole("dialog");
  await expectNoAxeViolations();
});

it("KeyboardHelp", async () => {
  render(<KeyboardHelp />);
  fireEvent.keyDown(document.body, { key: "?" });
  await screen.findByRole("dialog");
  await expectNoAxeViolations();
});
