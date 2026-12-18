import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "antd";
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";
import { Route, Routes } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import { getPublicConfig } from "../../api/userApi";
import LoginPage from "../LoginPage";
import RegisterPage from "../RegisterPage";

// registration-modes: the sign-in and register pages follow the server's mode.

jest.mock("../../api/userApi", () => ({ __esModule: true, getPublicConfig: jest.fn() }));
const mockRegister = jest.fn();
jest.mock("../../context/AuthContext", () => ({ useAuth: () => ({ register: mockRegister, login: jest.fn() }) }));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});
beforeEach(() => jest.clearAllMocks());

const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
const answer = (registration: "open" | "closed") =>
  (getPublicConfig as jest.Mock).mockResolvedValue({ registration });

function at(path: string) {
  render(
    <App>
      <TestRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/welcome" element={<p>Welcome page</p>} />
        </Routes>
      </TestRouter>
    </App>,
  );
}

const CLOSED = "Registration is closed on this server.";

it("sign-in offers Register when open", async () => {
  answer("open");
  at("/login");
  await waitFor(() => expect(getPublicConfig).toHaveBeenCalled());
  expect(screen.getByRole("link", { name: "Register" })).toBeInTheDocument();
});

it("sign-in hides Register when closed", async () => {
  answer("closed");
  at("/login");
  await waitFor(() => expect(screen.queryByRole("link", { name: "Register" })).toBeNull());
  expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
});

it("sign-in offers Register when the config can't be read", async () => {
  (getPublicConfig as jest.Mock).mockRejectedValue(new Error("offline"));
  at("/login");
  await waitFor(() => expect(getPublicConfig).toHaveBeenCalled());
  expect(screen.getByRole("link", { name: "Register" })).toBeInTheDocument();
});

it("register shows its form when open", async () => {
  answer("open");
  at("/register");
  await waitFor(() => expect(getPublicConfig).toHaveBeenCalled());
  expect(screen.getByRole("button", { name: "Register" })).toBeInTheDocument();
  expect(screen.queryByText(CLOSED)).toBeNull();
});

it("register shows the notice and a sign-in link, no form, when closed", async () => {
  answer("closed");
  at("/register");
  expect(await screen.findByText(CLOSED)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Sign In" })).toHaveAttribute("href", "/login");
  expect(screen.queryByLabelText("Username")).toBeNull();
  expect(screen.queryByRole("button", { name: "Register" })).toBeNull();
});

it("register shows its form when the config can't be read", async () => {
  (getPublicConfig as jest.Mock).mockRejectedValue(new Error("offline"));
  at("/register");
  await waitFor(() => expect(getPublicConfig).toHaveBeenCalled());
  expect(screen.getByLabelText("Username")).toBeInTheDocument();
});

it("a submit refused as closed shows that registration is closed", async () => {
  (getPublicConfig as jest.Mock).mockRejectedValue(new Error("offline"));
  mockRegister.mockRejectedValue(new AxiosError("Forbidden", "ERR_BAD_REQUEST", config, undefined, {
    status: 403, statusText: "", headers: {}, config, data: { detail: CLOSED },
  }));
  at("/register");
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "newuser" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Xk9#mQ2vTz8p" } });
  fireEvent.change(screen.getByLabelText("Confirm Password"), { target: { value: "Xk9#mQ2vTz8p" } });
  fireEvent.click(screen.getByRole("button", { name: "Register" }));
  await waitFor(() => expect(mockRegister).toHaveBeenCalled());
  expect((await screen.findAllByText(CLOSED)).length).toBeGreaterThan(0);
  expect(screen.queryByLabelText("Username")).toBeNull();
});

// taste-seed: a new account lands on the welcome page.
it("a successful sign-up opens the welcome page", async () => {
  answer("open");
  mockRegister.mockResolvedValue(undefined);
  at("/register");
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "newuser" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Xk9#mQ2vTz8p" } });
  fireEvent.change(screen.getByLabelText("Confirm Password"), { target: { value: "Xk9#mQ2vTz8p" } });
  fireEvent.click(screen.getByRole("button", { name: "Register" }));
  expect(await screen.findByText("Welcome page")).toBeInTheDocument();
});
