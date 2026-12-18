import { fireEvent, render, screen } from "@testing-library/react";
import { ConfigProvider } from "antd";
import { expectNoAxeViolations } from "../../testUtils/axe";
import { RatingModal } from "../watchlist/RatingModal";
import { MarkWatchedModal } from "../MarkWatchedModal";
import { AddToListModal } from "../AddToListModal";
import CSVUploadModal from "../CSVUploadModal";
import CSVImportAllModal from "../lists/CSVImportAllModal";
import TmdbImportModal from "../TmdbImportModal";
import ImdbImportModal from "../ImdbImportModal";
import KeyboardHelp from "../KeyboardHelp";
import { LibraryRepair } from "../LibraryRepair";
import { MyServicesPicker } from "../MyServicesPicker";
import { NoteDialog } from "../NoteDialog";
import { LogRewatchDialog } from "../LogRewatchDialog";
import { ViewingsDialog } from "../ViewingsDialog";
import { RewatchesContext } from "../../context/RewatchesContext";
import { MoveToPositionDialog } from "../lists/MoveToPositionDialog";
import { fetchMovieDetails, fetchProviderList } from "../../api/tmdb";

// axe-checks: the app's own dialogs, open, scanned for rule violations in
// jsdom (contrast is checked elsewhere; see src/testUtils/axe.ts). The e2e
// scan reaches pages, not dialogs behind a click.

jest.setTimeout(60_000);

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
// For Edit Profile's repair section: a title with neither a poster nor a zone.
const mockUnrepaired = [{ id: 550, type: "movie", title: "Fight Club", posterPath: null, watchedTz: "" }];
jest.mock("../../context/WatchlistContext", () => ({
  ...jest.requireActual("../../context/WatchlistContext"),
  useWatchlistContext: () => ({ watchlist: [], hasLoaded: true, reload: jest.fn() }),
}));
jest.mock("../../context/WatchedContext", () => ({
  ...jest.requireActual("../../context/WatchedContext"),
  useWatchedContext: () => ({ watchedList: mockUnrepaired, hasLoaded: true, reload: jest.fn() }),
}));
jest.mock("../../api/tmdb", () => ({
  __esModule: true, fetchMovieDetails: jest.fn(), fetchTVDetails: jest.fn(), fetchMoviePoster: jest.fn(), fetchTVPoster: jest.fn(),
  fetchProviderList: jest.fn(), findByImdbId: jest.fn(),
}));
const mockServices = {
  services: [{ providerId: 15, name: "Hulu", logoPath: null, addedAt: "2026-12-01T10:00:00Z" }],
  loading: false, error: null, retry: () => undefined, add: async () => undefined, remove: async () => undefined,
};
jest.mock("../../hooks/useMyServices", () => ({ useMyServices: () => mockServices }));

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

it("ImdbImportModal, with a file read", async () => {
  render(<ImdbImportModal open onClose={jest.fn()} />);
  const csv = "Const,Your Rating,Date Rated,Title,Title Type\ntt0137523,9,2019-05-04,Fight Club,Movie\ntt2301451,10,,Ozymandias,TV Episode";
  fireEvent.change(screen.getByLabelText("IMDb export file"), { target: { files: [new File([csv], "imdb.csv", { type: "text/csv" })] } });
  await screen.findByText("Left out: 1 episode.", {}, { timeout: 10_000 });
  await expectNoAxeViolations();
});

it("Edit Profile's repair section, with its confirmation open", async () => {
  render(<LibraryRepair header={<h3>Repair library</h3>} disabled={false} onBusyChange={jest.fn()} />);
  expect(screen.getByRole("button", { name: /Look up missing posters/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Set time zone to/ }));
  await screen.findByText(/can't be undone/);
  await expectNoAxeViolations();
});

it("Edit Profile's My services picker, open", async () => {
  (fetchProviderList as jest.Mock).mockResolvedValue({ data: { results: [
    { provider_id: 8, provider_name: "Netflix", logo_path: "/n.jpg", display_priority: 1, display_priorities: { US: 1 } },
  ] } });
  // As App renders it: virtual lists leave the role off their options.
  render(<ConfigProvider virtual={false}><MyServicesPicker /></ConfigProvider>);
  await screen.findByText("Hulu (not offered in United States)");
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "My services" }));
  await screen.findByTitle("Netflix");
  await expectNoAxeViolations();
});

it("MoveToPositionDialog", async () => {
  render(<MoveToPositionDialog label="Alien" position={2} count={5} onMove={jest.fn()} onClose={jest.fn()} />);
  await screen.findByRole("spinbutton", { name: "New position, 1 to 5" });
  await expectNoAxeViolations();
});

it("LogRewatchDialog", async () => {
  render(<LogRewatchDialog mediaId={550} mediaType="movie" onClose={jest.fn()} />);
  await screen.findByRole("dialog", { name: "Log a Rewatch" });
  await expectNoAxeViolations();
});

it("ViewingsDialog", async () => {
  const rewatch = {
    id: 1, mediaId: 550, mediaType: "movie", watchedAt: "2024-01-01T12:00:00Z", watchedTz: "", runtimeMinutes: null, platform: "Netflix",
  };
  render(
    <RewatchesContext.Provider value={{ request: jest.fn(), rewatchesOf: () => [rewatch] } as never}>
      <ViewingsDialog
        watch={{ id: 550, type: "movie", watchedAt: "2019-05-04T12:00:00Z", watchedTz: "", platform: null }}
        label="Fight Club" onClose={jest.fn()}
      />
    </RewatchesContext.Provider>,
  );
  await screen.findByRole("dialog", { name: "Fight Club: watched 2×" });
  await expectNoAxeViolations();
});

it("NoteDialog", async () => {
  render(<NoteDialog label="Dune" note="IMAX if possible" onSave={jest.fn()} onClose={jest.fn()} />);
  await screen.findByRole("dialog");
  await expectNoAxeViolations();
});

it("KeyboardHelp", async () => {
  render(<KeyboardHelp />);
  fireEvent.keyDown(document.body, { key: "?" });
  await screen.findByRole("dialog");
  await expectNoAxeViolations();
});
