import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ProfileModal from "../ProfileModal";
import { getTMDBAuthStatus, sendVerificationEmail } from "../../api/userApi";
import { AxiosError, AxiosHeaders } from "axios";

// verify-email: the Verified / Unverified tag by the Email field, and "send again".

const mockUser = {
  id: 1, username: "a", email: "a@x.test", first_name: "", last_name: "", is_staff: false, avatar_url: null,
  email_verified: false,
};
const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn() };
const mockLibrary = { isLoading: false, error: null, hasLoaded: true };
jest.mock("../../context/AuthContext", () => ({
  AuthContext: jest.requireActual("react").createContext(null),
  useAuth: () => ({ user: mockUser, updateProfile: jest.fn(), setUserData: jest.fn(() => true), logout: jest.fn() }),
}));
jest.mock("../../context/WatchlistContext", () => ({ useWatchlistContext: () => ({ watchlist: [], ...mockLibrary }) }));
jest.mock("../../context/WatchedContext", () => ({ useWatchedContext: () => ({ watchedList: [], ...mockLibrary }) }));
jest.mock("../../context/RatingsContext", () => ({ useRatingsContext: () => ({ ratings: {}, ...mockLibrary }) }));
jest.mock("../../context/useListsContext", () => ({ useListsContext: () => ({ lists: [], ...mockLibrary }) }));
jest.mock("../../context/UIContext", () => ({
  UIContext: jest.requireActual("react").createContext(null),
  useUIContext: () => ({ region: "US", setRegion: jest.fn() }),
}));
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));
jest.mock("../../api/tmdb", () => ({
  fetchProviderRegions: () => new Promise(() => {}), fetchProviderList: () => new Promise(() => {}),
}));
jest.mock("../TmdbImportModal", () => () => null);
jest.mock("../ImdbImportModal", () => () => null);
jest.mock("../CSVUploadModal", () => () => null);
jest.mock("../lists/CSVImportAllModal", () => () => null);
jest.mock("../../api/userApi", () => ({
  __esModule: true,
  default: { get: jest.fn(() => new Promise(() => {})), delete: jest.fn() },
  SessionEndedError: class extends Error {},
  getTMDBAuthStatus: jest.fn(),
  sendVerificationEmail: jest.fn(),
  getTMDBRequestToken: jest.fn(), disconnectTMDB: jest.fn(), uploadAvatar: jest.fn(), removeAvatar: jest.fn(),
  getFollowedPeople: jest.fn(), getAllEpisodeProgress: jest.fn(),
  clearLibrary: jest.fn(), deleteAccount: jest.fn(), currentSessionGeneration: () => 1, isCurrentSession: () => true,
}));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});
jest.setTimeout(40000);

function httpError(status: number, detail: string): AxiosError {
  return new AxiosError("failed", undefined, undefined, undefined, {
    status, statusText: "", headers: new AxiosHeaders(), config: { headers: new AxiosHeaders() }, data: { detail },
  });
}

beforeEach(() => {
  mockUser.email = "a@x.test";
  mockUser.email_verified = false;
  (getTMDBAuthStatus as jest.Mock).mockResolvedValue({ data: { connected: false, needsReconnect: false } });
});

const sendAgain = () => screen.findByRole("button", { name: /Send confirmation link again/ });

it("an unverified address is marked and can be sent the link again", async () => {
  (sendVerificationEmail as jest.Mock).mockResolvedValue({ data: { detail: "Confirmation link sent." } });
  render(<ProfileModal open onClose={jest.fn()} />);
  expect(await screen.findByText("Unverified")).toBeInTheDocument();
  expect(screen.queryByText("Verified")).toBeNull();
  fireEvent.click(await sendAgain());
  await waitFor(() => expect(mockToast.showSuccess).toHaveBeenCalledWith("Confirmation link sent. Check your inbox."));
  expect(sendVerificationEmail).toHaveBeenCalledTimes(1);
});

it("success is not shown before the request resolves", async () => {
  let finish: (v: unknown) => void = () => {};
  (sendVerificationEmail as jest.Mock).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  render(<ProfileModal open onClose={jest.fn()} />);
  fireEvent.click(await sendAgain());
  expect(mockToast.showSuccess).not.toHaveBeenCalled();
  finish({ data: {} });
  await waitFor(() => expect(mockToast.showSuccess).toHaveBeenCalled());
});

it("a verified address is marked Verified with nothing to send", async () => {
  mockUser.email_verified = true;
  render(<ProfileModal open onClose={jest.fn()} />);
  expect(await screen.findByText("Verified")).toBeInTheDocument();
  expect(screen.queryByText("Unverified")).toBeNull();
  expect(screen.queryByRole("button", { name: /Send confirmation link again/ })).toBeNull();
});

it("an account without an address shows neither tag nor the link", async () => {
  mockUser.email = "";
  render(<ProfileModal open onClose={jest.fn()} />);
  expect(await screen.findByLabelText(/Email/)).toBeInTheDocument();
  expect(screen.queryByText("Unverified")).toBeNull();
  expect(screen.queryByText("Verified")).toBeNull();
  expect(screen.queryByRole("button", { name: /Send confirmation link again/ })).toBeNull();
});

it("a rate limit or a refusal shows the server's reason", async () => {
  render(<ProfileModal open onClose={jest.fn()} />);
  (sendVerificationEmail as jest.Mock).mockRejectedValueOnce(
    httpError(429, "Request was throttled. Expected available in 3000 seconds."),
  );
  fireEvent.click(await sendAgain());
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalledWith(
    "Request was throttled. Expected available in 3000 seconds.",
  ));
  (sendVerificationEmail as jest.Mock).mockRejectedValueOnce(httpError(400, "This email address is already verified."));
  fireEvent.click(await sendAgain());
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalledWith("This email address is already verified."));
  expect(mockToast.showSuccess).not.toHaveBeenCalled();
});
