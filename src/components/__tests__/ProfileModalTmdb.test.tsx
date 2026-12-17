import { fireEvent, render, screen } from "@testing-library/react";
import ProfileModal from "../ProfileModal";
import { getTMDBAuthStatus } from "../../api/userApi";

// tmdb-connection-health: Edit Profile's TMDB block in each connection state.

const mockLibrary = { isLoading: false, error: null, hasLoaded: true };
jest.mock("../../context/AuthContext", () => ({
  AuthContext: jest.requireActual("react").createContext(null),
  useAuth: () => ({
    user: { id: 1, username: "a", email: "a@x.test", first_name: "", last_name: "", is_staff: false, avatar_url: null, email_verified: false },
    updateProfile: jest.fn(), setUserData: jest.fn(() => true), logout: jest.fn(),
  }),
}));
jest.mock("../../context/WatchlistContext", () => ({ useWatchlistContext: () => ({ watchlist: [], ...mockLibrary }) }));
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: () => ({ watchedList: [], ...mockLibrary }) }));
jest.mock("../../context/RatingsContext", () => ({ useRatingsContext: () => ({ ratings: {}, ...mockLibrary }) }));
jest.mock("../../context/useListsContext", () => ({ useListsContext: () => ({ lists: [], ...mockLibrary }) }));
jest.mock("../../context/UIContext", () => ({
  UIContext: jest.requireActual("react").createContext(null),
  useUIContext: () => ({ region: "US", setRegion: jest.fn() }),
}));
jest.mock("../../hooks/useToast", () => ({ useToast: () => ({ showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn() }) }));
jest.mock("../../api/tmdb", () => ({
  fetchProviderRegions: () => new Promise(() => {}), fetchProviderList: () => new Promise(() => {}),
}));
// A stand-in that can report a refused read, as the real dialog does on a 409.
jest.mock("../TmdbImportModal", () => (props: { open: boolean; onConnectionRefused?: () => void }) =>
  props.open
    ? jest.requireActual("react").createElement("button", { onClick: props.onConnectionRefused }, "Refuse read")
    : null);
jest.mock("../CSVUploadModal", () => () => null);
jest.mock("../ImdbImportModal", () => () => null);
jest.mock("../lists/CSVImportAllModal", () => () => null);
jest.mock("../../api/userApi", () => ({
  __esModule: true,
  default: { get: jest.fn(() => new Promise(() => {})), delete: jest.fn() },
  SessionEndedError: class extends Error {},
  getTMDBAuthStatus: jest.fn(),
  getTMDBRequestToken: jest.fn(), disconnectTMDB: jest.fn(), uploadAvatar: jest.fn(), removeAvatar: jest.fn(),
  getFollowedPeople: jest.fn(), getAllEpisodeProgress: jest.fn(),
  clearLibrary: jest.fn(), deleteAccount: jest.fn(), currentSessionGeneration: () => 1, isCurrentSession: () => true,
}));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});
// The whole tabbed dialog renders slowly in jsdom.
jest.setTimeout(40000);

async function openTmdbBlock() {
  render(<ProfileModal open onClose={jest.fn()} />);
  fireEvent.click(await screen.findByRole("tab", { name: "Data & TMDB" }));
}

const status = (connected: boolean, needsReconnect: boolean) =>
  (getTMDBAuthStatus as jest.Mock).mockResolvedValue({ data: { connected, needsReconnect } });

it("a marked connection says it needs reconnecting and offers Reconnect and Disconnect", async () => {
  status(true, true);
  await openTmdbBlock();
  expect(await screen.findByText("Needs reconnecting")).toBeInTheDocument();
  expect(screen.getByText(/new ratings aren't reaching your TMDB account/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Reconnect TMDB/ })).toBeEnabled();
  expect(screen.getByRole("button", { name: /Disconnect/ })).toBeEnabled();
  // A marked connection would only be refused: no import offered.
  expect(screen.queryByRole("button", { name: /Import from TMDB/ })).toBeNull();
  expect(screen.queryByText("Connected")).toBeNull();
});

it("a healthy connection shows Connected, as before", async () => {
  status(true, false);
  await openTmdbBlock();
  expect(await screen.findByText("Connected")).toBeInTheDocument();
  expect(screen.queryByText("Needs reconnecting")).toBeNull();
  expect(screen.queryByRole("button", { name: /Reconnect TMDB/ })).toBeNull();
  expect(screen.getByRole("button", { name: /Import from TMDB/ })).toBeEnabled();
});

it("no connection offers to connect", async () => {
  status(false, false);
  await openTmdbBlock();
  expect(await screen.findByRole("button", { name: /Connect TMDB Account/ })).toBeInTheDocument();
  expect(screen.queryByText("Needs reconnecting")).toBeNull();
  expect(screen.queryByRole("button", { name: /Import from TMDB/ })).toBeNull();
});

it("a failed check offers Retry, not a connection state", async () => {
  (getTMDBAuthStatus as jest.Mock).mockRejectedValue(new Error("offline"));
  await openTmdbBlock();
  expect(await screen.findByText(/Couldn't check your TMDB connection/)).toBeInTheDocument();
  expect(screen.queryByText("Needs reconnecting")).toBeNull();
  expect(screen.queryByText("Connected")).toBeNull();
});

it("a read the server refuses from the import dialog turns Connected into Needs reconnecting", async () => {
  status(true, false);
  await openTmdbBlock();
  fireEvent.click(await screen.findByRole("button", { name: /Import from TMDB/ }));
  // The server marked the connection while refusing the read.
  status(true, true);
  fireEvent.click(screen.getByRole("button", { name: "Refuse read" }));
  expect(await screen.findByText("Needs reconnecting")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Reconnect TMDB/ })).toBeEnabled();
  expect(getTMDBAuthStatus).toHaveBeenCalledTimes(2);
});
