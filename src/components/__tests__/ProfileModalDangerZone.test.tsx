import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ProfileModal from "../ProfileModal";
import { FollowedPeopleContext } from "../../context/FollowedPeopleContext";
import {
  clearLibrary, getAllEpisodeProgress, getDismissedRecommendations, getFollowedCompanies, getFollowedPeople, getMutedTitles,
  getHiddenSuggestions, getMyServices, getRewatches,
} from "../../api/userApi";
import { downloadAllAsZip } from "../../utils/export";

// account-safety-net: a backup beside the destructive actions, and one
// password-gated clear of the whole library.

const mockReloads = {
  watchlist: jest.fn(() => Promise.resolve()),
  watched: jest.fn(() => Promise.resolve()),
  ratings: jest.fn(() => Promise.resolve()),
  lists: jest.fn(() => Promise.resolve()),
};
const mockLibrary = { isLoading: false, error: null as unknown, hasLoaded: true };
// eslint-disable-next-line no-var -- read from a hoisted jest.mock factory
var mockRatingsError: unknown = null;
jest.mock("../../context/AuthContext", () => ({
  AuthContext: jest.requireActual("react").createContext(null),
  useAuth: () => ({
    user: { id: 1, username: "a", email: "a@x.test", first_name: "", last_name: "", is_staff: false, avatar_url: null, email_verified: false },
    updateProfile: jest.fn(), setUserData: jest.fn(() => true), logout: jest.fn(),
  }),
}));
jest.mock("../../context/WatchlistContext", () => ({
  useWatchlistContext: () => ({ watchlist: [], ...mockLibrary, reload: mockReloads.watchlist }),
}));
jest.mock("../../context/WatchedContext", () => ({
  useWatchedContext: () => ({ watchedList: [], ...mockLibrary, reload: mockReloads.watched }),
}));
jest.mock("../../context/RatingsContext", () => ({
  useRatingsContext: () => ({ ratings: {}, ...mockLibrary, error: mockRatingsError, reload: mockReloads.ratings }),
}));
jest.mock("../../context/useListsContext", () => ({
  useListsContext: () => ({ lists: [], ...mockLibrary, reloadLists: mockReloads.lists }),
}));
jest.mock("../../context/UIContext", () => ({
  UIContext: jest.requireActual("react").createContext(null),
  useUIContext: () => ({ region: "US", setRegion: jest.fn() }),
}));
const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));
jest.mock("../../api/tmdb", () => ({
  fetchProviderRegions: () => new Promise(() => {}), fetchProviderList: () => new Promise(() => {}),
}));
jest.mock("../TmdbImportModal", () => () => null);
jest.mock("../ImdbImportModal", () => () => null);
jest.mock("../CSVUploadModal", () => () => null);
jest.mock("../lists/CSVImportAllModal", () => () => null);
jest.mock("../../utils/export", () => ({ downloadAllAsZip: jest.fn(() => Promise.resolve()) }));
jest.mock("../../api/userApi", () => ({
  __esModule: true,
  default: { get: jest.fn(() => new Promise(() => {})), delete: jest.fn() },
  SessionEndedError: class extends Error {},
  getTMDBAuthStatus: () => Promise.resolve({ data: { connected: false } }),
  getTMDBRequestToken: jest.fn(), disconnectTMDB: jest.fn(), uploadAvatar: jest.fn(), removeAvatar: jest.fn(),
  getFollowedPeople: jest.fn(() => Promise.resolve([])),
  getAllEpisodeProgress: jest.fn(() => Promise.resolve([])),
  getMutedTitles: jest.fn(() => Promise.resolve([])),
  getDismissedRecommendations: jest.fn(() => Promise.resolve([])),
  getHiddenSuggestions: jest.fn(() => Promise.resolve([])),
  getRewatches: jest.fn(() => Promise.resolve([])),
  getFollowedCompanies: jest.fn(() => Promise.resolve([])),
  getMyServices: jest.fn(),
  clearLibrary: jest.fn(), deleteAccount: jest.fn(),
  currentSessionGeneration: () => 1,
  isCurrentSession: () => true,
}));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});
const reloadFollowed = jest.fn(() => Promise.resolve());

// CRA's resetMocks empties every jest.fn before each test, so implementations
// are set here, not in the mock factories.
beforeEach(() => {
  mockRatingsError = null;
  for (const reload of [...Object.values(mockReloads), reloadFollowed]) reload.mockResolvedValue(undefined);
  (getFollowedPeople as jest.Mock).mockResolvedValue([]);
  (getAllEpisodeProgress as jest.Mock).mockResolvedValue([]);
  (getMutedTitles as jest.Mock).mockResolvedValue([]);
  (getDismissedRecommendations as jest.Mock).mockResolvedValue([]);
  (getHiddenSuggestions as jest.Mock).mockResolvedValue([]);
  (getRewatches as jest.Mock).mockResolvedValue([]);
  (getFollowedCompanies as jest.Mock).mockResolvedValue([]);
  (getMyServices as jest.Mock).mockResolvedValue({ data: [] });
  (downloadAllAsZip as jest.Mock).mockResolvedValue(undefined);
});

async function openDangerZone(onClose = jest.fn()) {
  render(
    <FollowedPeopleContext.Provider value={{ reload: reloadFollowed } as never}>
      <ProfileModal open onClose={onClose} />
    </FollowedPeopleContext.Provider>,
  );
  fireEvent.click(await screen.findByRole("tab", { name: "Danger Zone" }));
  return onClose;
}

async function confirmClear(password = "Xk9#mQ2vTz8p") {
  fireEvent.change(screen.getByLabelText("Password to clear your library"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: /Clear My Library/ }));
  const popup = await screen.findByRole("tooltip");
  fireEvent.click(within(popup).getByRole("button", { name: "Clear Library" }));
}

const COUNTS = { watched: 3, watchlist: 0, ratings: 1, lists: 1, listItems: 2, followed: 0, services: 2, episodeProgress: 0, didntFinish: 0 };

it("the backup button saves the same backup as Export All", async () => {
  await openDangerZone();
  fireEvent.click(screen.getByRole("button", { name: /Download a backup first/ }));
  await waitFor(() => expect(downloadAllAsZip).toHaveBeenCalledTimes(1));
}, 40000);

it("a failed part blocks the backup and names it, with Retry", async () => {
  mockRatingsError = new Error("load failed");
  await openDangerZone();
  fireEvent.click(screen.getByRole("button", { name: /Download a backup first/ }));
  expect(await screen.findByText("Couldn't load your ratings. The backup would be incomplete.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  expect(downloadAllAsZip).not.toHaveBeenCalled();
}, 40000);

it("the backup carries the rewatches, and their failure blocks it", async () => {
  const rewatch = { id: 4, mediaId: 949, mediaType: "movie", watchedAt: "2024-01-01T12:00:00Z", watchedTz: "", runtimeMinutes: null, platform: null };
  (getRewatches as jest.Mock).mockResolvedValueOnce([rewatch]).mockRejectedValueOnce(new Error("down"));
  await openDangerZone();
  fireEvent.click(screen.getByRole("button", { name: /Download a backup first/ }));
  await waitFor(() => expect(downloadAllAsZip).toHaveBeenCalledTimes(1));
  expect((downloadAllAsZip as jest.Mock).mock.calls[0][4]).toMatchObject({ rewatches: [rewatch] });
  fireEvent.click(await screen.findByRole("button", { name: /Download a backup first/ }));
  expect(await screen.findByText("Couldn't load your rewatches. The backup would be incomplete.")).toBeInTheDocument();
  expect(downloadAllAsZip).toHaveBeenCalledTimes(1);
}, 40000);

it("the backup carries the streaming services, and their failure blocks it", async () => {
  const netflix = { providerId: 8, name: "Netflix", logoPath: null, addedAt: "2026-12-01T10:00:00Z" };
  (getMyServices as jest.Mock).mockRejectedValueOnce(new Error("down")).mockResolvedValue({ data: [netflix] });
  await openDangerZone();
  fireEvent.click(screen.getByRole("button", { name: /Download a backup first/ }));
  expect(await screen.findByText("Couldn't load your streaming services. The backup would be incomplete.")).toBeInTheDocument();
  expect(downloadAllAsZip).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /Download a backup first/ }));
  await waitFor(() => expect(downloadAllAsZip).toHaveBeenCalledTimes(1));
  expect((downloadAllAsZip as jest.Mock).mock.calls[0]).toContainEqual(expect.objectContaining({ services: [netflix] }));
}, 40000);

it("a successful clear reports the counts and reloads every part", async () => {
  (clearLibrary as jest.Mock).mockResolvedValue({ data: COUNTS });
  await openDangerZone();
  await confirmClear();
  await waitFor(() => expect(mockToast.showSuccess).toHaveBeenCalledWith(
    "Library cleared: removed 3 watched, 1 rating, 1 list (2 items), 2 streaming services.",
  ));
  expect(clearLibrary).toHaveBeenCalledWith("Xk9#mQ2vTz8p");
  for (const reload of [...Object.values(mockReloads), reloadFollowed]) expect(reload).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("Password to clear your library")).toHaveValue("");
}, 40000);

it("a failed clear shows the error, clears the password and reloads nothing", async () => {
  (clearLibrary as jest.Mock).mockRejectedValue(new Error("nope"));
  const onClose = await openDangerZone();
  await confirmClear();
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalledWith(
    "Couldn't clear your library. Nothing was removed.",
  ));
  expect(screen.getByLabelText("Password to clear your library")).toHaveValue("");
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  for (const reload of Object.values(mockReloads)) expect(reload).not.toHaveBeenCalled();
}, 40000);

it("the dialog can't be closed while a clear runs", async () => {
  let finish: (v: unknown) => void = () => {};
  (clearLibrary as jest.Mock).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  const onClose = await openDangerZone();
  await confirmClear();
  await waitFor(() => expect(screen.queryByRole("button", { name: /close/i })).toBeNull());
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape", keyCode: 27 });
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => finish({ data: COUNTS }));
  expect(await screen.findByRole("button", { name: /close/i })).toBeInTheDocument();
}, 40000);
