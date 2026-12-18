import { fireEvent, render, screen } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { Route, Routes } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import UndoChangePage from "../UndoChangePage";
import { undoAccountChange } from "../../api/userApi";

// undo-account-change: the "this wasn't me" page changes nothing until its button.

jest.setTimeout(20000);

jest.mock("../../hooks/usePageTitle", () => ({ usePageTitle: jest.fn() }));
jest.mock("../../api/userApi", () => ({ __esModule: true, undoAccountChange: jest.fn() }));
const mockAuth: { user: { id: number } | null; logout: jest.Mock } = { user: null, logout: jest.fn() };
jest.mock("../../context/AuthContext", () => ({ useAuth: () => mockAuth }));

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

function openLink() {
  render(
    <TestRouter initialEntries={["/undo-change/tok:en"]}>
      <Routes>
        <Route path="/undo-change/:token" element={<UndoChangePage />} />
        <Route path="/login" element={<div>sign-in page</div>} />
      </Routes>
    </TestRouter>,
  );
}

const press = () => fireEvent.click(screen.getByRole("button", { name: "Secure my account" }));

beforeEach(() => {
  mockAuth.user = null;
  mockAuth.logout = jest.fn();
  (undoAccountChange as jest.Mock).mockResolvedValue({ data: { detail: "Your account is secured." } });
});

it("explains what the button does and makes no request on load", () => {
  openLink();
  expect(screen.getByText(/replace the password with one nobody knows/)).toBeInTheDocument();
  expect(screen.getByText(/sign every device out/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Secure my account" })).toBeEnabled();
  expect(undoAccountChange).not.toHaveBeenCalled();
});

it("secures the account on the button press and points to the reset mail", async () => {
  openLink();
  press();
  expect(await screen.findByText("Your account is secured.")).toBeInTheDocument();
  expect(screen.getByText(/link to set a new password/)).toBeInTheDocument();
  expect(undoAccountChange).toHaveBeenCalledWith("tok:en");
  fireEvent.click(screen.getByRole("link", { name: "Go to sign in" }));
  expect(await screen.findByText("sign-in page")).toBeInTheDocument();
});

it("a signed-in tab is signed out once the account is secured", async () => {
  mockAuth.user = { id: 1 };
  openLink();
  press();
  expect(await screen.findByText("Your account is secured.")).toBeInTheDocument();
  expect(mockAuth.logout).toHaveBeenCalledTimes(1);
});

it("a signed-out tab has nothing to sign out", async () => {
  openLink();
  press();
  expect(await screen.findByText("Your account is secured.")).toBeInTheDocument();
  expect(mockAuth.logout).not.toHaveBeenCalled();
});

it("an unusable link on a signed-in tab keeps it signed in", async () => {
  mockAuth.user = { id: 1 };
  (undoAccountChange as jest.Mock).mockRejectedValue(httpError(400, "This link is invalid or has expired."));
  openLink();
  press();
  expect(await screen.findByText("This link is invalid or has expired.")).toBeInTheDocument();
  expect(mockAuth.logout).not.toHaveBeenCalled();
});

it("an unusable link shows the invalid screen, with no retry", async () => {
  (undoAccountChange as jest.Mock).mockRejectedValue(httpError(400, "This link is invalid or has expired."));
  openLink();
  press();
  expect(await screen.findByText("This link is invalid or has expired.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Secure my account" })).toBeNull();
});

it("a rate limit shows the server's message and keeps the button", async () => {
  (undoAccountChange as jest.Mock).mockRejectedValueOnce(
    httpError(429, "Request was throttled. Expected available in 300 seconds."),
  );
  openLink();
  press();
  expect(await screen.findByText("Request was throttled. Expected available in 300 seconds.")).toBeInTheDocument();
  press();
  expect(await screen.findByText("Your account is secured.")).toBeInTheDocument();
});

it("no connection says so and keeps the button", async () => {
  (undoAccountChange as jest.Mock).mockRejectedValueOnce(new AxiosError("Network Error"));
  openLink();
  press();
  expect(await screen.findByText("Can't reach the server. Check your connection and try again.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Secure my account" })).toBeEnabled();
});

it("a second press while the first is pending sends one request", async () => {
  let finish: (v: unknown) => void = () => {};
  (undoAccountChange as jest.Mock).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  openLink();
  // Held: its accessible name gains "loading" once the request starts.
  const button = screen.getByRole("button", { name: "Secure my account" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(undoAccountChange).toHaveBeenCalledTimes(1);
  finish({ data: {} });
  expect(await screen.findByText("Your account is secured.")).toBeInTheDocument();
});
