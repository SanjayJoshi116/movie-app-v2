import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { Route, Routes } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import VerifyEmailPage from "../VerifyEmailPage";
import { confirmEmail, getProfile } from "../../api/userApi";
import type { AuthUser } from "../../types/domain";

// verify-email: nothing is confirmed by loading the page, only by the button.

jest.setTimeout(20000);

const USER: AuthUser = {
  id: 1, username: "ivy", email: "ivy@x.test", first_name: "", last_name: "", is_staff: false, avatar_url: null,
  email_verified: false,
};
const mockAuth: { user: AuthUser | null; setUserData: jest.Mock } = { user: null, setUserData: jest.fn() };
jest.mock("../../context/AuthContext", () => ({ useAuth: () => mockAuth }));
jest.mock("../../hooks/usePageTitle", () => ({ usePageTitle: jest.fn() }));
jest.mock("../../api/userApi", () => ({
  __esModule: true,
  confirmEmail: jest.fn(),
  getProfile: jest.fn(),
  currentSessionGeneration: () => 1,
  isCurrentSession: () => true,
}));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

function httpError(status: number, detail: string): AxiosError {
  return new AxiosError("failed", undefined, undefined, undefined, {
    status, statusText: "", headers: new AxiosHeaders(), config: { headers: new AxiosHeaders() }, data: { detail },
  });
}

function openLink(path = "/verify-email/tok:en") {
  render(
    <TestRouter initialEntries={[path]}>
      <Routes>
        <Route path="/verify-email/:token" element={<VerifyEmailPage />} />
        <Route path="/login" element={<div>sign-in page</div>} />
        <Route path="/movies" element={<div>movies page</div>} />
      </Routes>
    </TestRouter>,
  );
}

const press = () => fireEvent.click(screen.getByRole("button", { name: "Confirm this address" }));

beforeEach(() => {
  mockAuth.user = null;
  mockAuth.setUserData.mockReturnValue(true);
  (confirmEmail as jest.Mock).mockResolvedValue({ data: { detail: "Email address verified." } });
  (getProfile as jest.Mock).mockResolvedValue({ data: { ...USER, email_verified: true } });
});

it("makes no request on load", () => {
  openLink();
  expect(screen.getByRole("button", { name: "Confirm this address" })).toBeEnabled();
  expect(confirmEmail).not.toHaveBeenCalled();
});

it("confirms on the button press and says so, signed out", async () => {
  openLink();
  press();
  expect(await screen.findByText("Your email address is confirmed.")).toBeInTheDocument();
  expect(confirmEmail).toHaveBeenCalledWith("tok:en");
  expect(getProfile).not.toHaveBeenCalled(); // nobody signed in on this device
  fireEvent.click(screen.getByRole("link", { name: "Sign in" }));
  expect(await screen.findByText("sign-in page")).toBeInTheDocument();
});

it("a signed-in tab refreshes its user, so Edit Profile shows Verified without a reload", async () => {
  mockAuth.user = USER;
  openLink();
  press();
  expect(await screen.findByText("Your email address is confirmed.")).toBeInTheDocument();
  await waitFor(() => expect(mockAuth.setUserData).toHaveBeenCalledWith({ ...USER, email_verified: true }));
  expect(screen.getByRole("link", { name: "Back to CINE DB" })).toHaveAttribute("href", "/movies");
});

it("a failed profile refresh still reports the confirmation", async () => {
  mockAuth.user = USER;
  (getProfile as jest.Mock).mockRejectedValue(new Error("offline"));
  openLink();
  press();
  expect(await screen.findByText("Your email address is confirmed.")).toBeInTheDocument();
  expect(mockAuth.setUserData).not.toHaveBeenCalled();
});

it("an unusable link shows the invalid screen, with no retry", async () => {
  (confirmEmail as jest.Mock).mockRejectedValue(httpError(400, "This link is invalid or has expired."));
  openLink();
  press();
  expect(await screen.findByText("This link is invalid or has expired.")).toBeInTheDocument();
  expect(screen.getByText(/Ask for a new one from Edit Profile/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Confirm this address" })).toBeNull();
});

it("a rate limit shows the server's message and keeps the button", async () => {
  (confirmEmail as jest.Mock).mockRejectedValueOnce(httpError(429, "Request was throttled. Expected available in 40 seconds."));
  openLink();
  press();
  expect(await screen.findByText("Request was throttled. Expected available in 40 seconds.")).toBeInTheDocument();
  press();
  expect(await screen.findByText("Your email address is confirmed.")).toBeInTheDocument();
});

it("no connection says so and keeps the button", async () => {
  (confirmEmail as jest.Mock).mockRejectedValueOnce(new AxiosError("Network Error"));
  openLink();
  press();
  expect(await screen.findByText("Can't reach the server. Check your connection and try again.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Confirm this address" })).toBeEnabled();
});

it("a second press while the first is pending sends one request", async () => {
  let finish: (v: unknown) => void = () => {};
  (confirmEmail as jest.Mock).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  openLink();
  // Held: its accessible name gains "loading" once the request starts.
  const button = screen.getByRole("button", { name: "Confirm this address" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(confirmEmail).toHaveBeenCalledTimes(1);
  finish({ data: {} });
  expect(await screen.findByText("Your email address is confirmed.")).toBeInTheDocument();
});
