import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import MediaCard from "../MediaCard";
import { useGridKeys } from "../../hooks/useGridKeys";
import type { MediaSummary } from "../../utils/mediaSummary";

// keyboard-grids: `w`/`m` click the focused card's own buttons, so the write,
// the dialog and the message are exactly the button's.

const mockIsWatched = jest.fn(() => false);
const mockIsIn = jest.fn(() => false);
const mockWatched = { add: jest.fn(async () => undefined), remove: jest.fn(async () => undefined) };
const mockWatchlist = { add: jest.fn(async () => undefined), remove: jest.fn() };
const mockShowSuccess = jest.fn();
const mockShowUndo = jest.fn();
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: () => ({ isWatched: mockIsWatched, ...mockWatched }) }));
jest.mock("../../context/WatchlistContext", () => ({ useWatchlistContext: () => ({ isIn: mockIsIn, ...mockWatchlist }) }));
jest.mock("../../hooks/useActionIconColor", () => ({ useActionIconColor: () => "currentColor" }));
jest.mock("../../hooks/useScrollBehavior", () => ({ useScrollBehavior: () => "auto" }));
jest.mock("../../hooks/useToast", () => ({ useToast: () => ({ showSuccess: mockShowSuccess, showError: () => undefined, showUndo: mockShowUndo }) }));
jest.mock("../MarkWatchedModal", () => ({
  MarkWatchedModal: ({ open, mediaId, mediaType }: { open: boolean; mediaId: number; mediaType: string }) =>
    (open ? <div data-testid="mark-watched">{`${mediaType}:${mediaId}`}</div> : null),
}));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  mockIsWatched.mockReturnValue(false);
  mockIsIn.mockReturnValue(false);
  mockWatched.add.mockResolvedValue(undefined);
  mockWatched.remove.mockResolvedValue(undefined);
  mockWatchlist.add.mockResolvedValue(undefined);
  mockWatchlist.remove.mockResolvedValue({ id: 550, type: "movie" });
});

const MOVIE: MediaSummary = { id: 550, type: "movie", title: "Fight Club", posterPath: "/fc.jpg", voteAverage: 8.4, year: "1999" };

function Grid() {
  const onKeyDown = useGridKeys();
  return (
    <div onKeyDown={onKeyDown}>
      <div><MediaCard {...MOVIE} onKnowMore={() => undefined} /></div>
    </div>
  );
}

function renderGrid() {
  return render(<TestRouter><Grid /></TestRouter>);
}

const poster = () => screen.getByRole("link", { name: "Fight Club" });

it("w adds to the watchlist with the button's message, focus staying on the card", async () => {
  renderGrid();
  poster().focus();
  fireEvent.keyDown(poster(), { key: "w" });
  await waitFor(() => expect(mockShowSuccess).toHaveBeenCalledWith("Added to watchlist"));
  expect(mockWatchlist.add).toHaveBeenCalledWith(expect.objectContaining({ id: 550, type: "movie" }));
  expect(poster()).toHaveFocus();
});

it("w removes a title already on the watchlist", async () => {
  mockIsIn.mockReturnValue(true);
  renderGrid();
  poster().focus();
  fireEvent.keyDown(poster(), { key: "w" });
  await waitFor(() => expect(mockShowUndo).toHaveBeenCalledWith("Removed from watchlist: Fight Club", "movie-550", expect.any(Function)));
  expect(mockWatchlist.remove).toHaveBeenCalledWith(550, "movie");
  expect(mockWatchlist.add).not.toHaveBeenCalled();
});

it("m opens Mark as Watched for an unwatched title", () => {
  renderGrid();
  poster().focus();
  fireEvent.keyDown(poster(), { key: "m" });
  expect(screen.getByTestId("mark-watched")).toHaveTextContent("movie:550");
  expect(mockWatched.add).not.toHaveBeenCalled();
});

it("m does nothing on a watched title: unmarking stays a click", () => {
  mockIsWatched.mockReturnValue(true);
  renderGrid();
  poster().focus();
  fireEvent.keyDown(poster(), { key: "m" });
  expect(mockWatched.remove).not.toHaveBeenCalled();
  expect(screen.queryByTestId("mark-watched")).toBeNull();
  expect(mockShowSuccess).not.toHaveBeenCalled();
});

it("works from the card's own buttons too", async () => {
  renderGrid();
  const details = screen.getByRole("button", { name: "Details for Fight Club" });
  details.focus();
  fireEvent.keyDown(details, { key: "w" });
  await waitFor(() => expect(mockWatchlist.add).toHaveBeenCalledTimes(1));
});

it.each([
  { what: "a held (repeating) key", init: { repeat: true } },
  { what: "Ctrl", init: { ctrlKey: true } },
  { what: "Meta", init: { metaKey: true } },
  { what: "Alt", init: { altKey: true } },
  { what: "Shift", init: { shiftKey: true } },
])("ignores w with $what", ({ init }) => {
  renderGrid();
  poster().focus();
  fireEvent.keyDown(poster(), { key: "w", ...init });
  expect(mockWatchlist.add).not.toHaveBeenCalled();
});

it("does nothing without a focused card", () => {
  renderGrid();
  fireEvent.keyDown(document.body, { key: "w" });
  fireEvent.keyDown(document.body, { key: "m" });
  expect(mockWatchlist.add).not.toHaveBeenCalled();
  expect(screen.queryByTestId("mark-watched")).toBeNull();
});

it("unmarking on the card offers Undo", async () => {
  mockIsWatched.mockReturnValue(true);
  mockWatched.remove.mockResolvedValue({ id: 550, type: "movie" } as never);
  renderGrid();
  fireEvent.click(screen.getByRole("button", { name: "Unmark watched: Fight Club" }));
  await waitFor(() => expect(mockShowUndo).toHaveBeenCalledWith("Removed from watched: Fight Club", "movie-550", expect.any(Function)));
});
