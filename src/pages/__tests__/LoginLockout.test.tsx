import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "antd";
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";
import { Route, Routes } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import LoginPage from "../LoginPage";

const mockLogin = jest.fn();
jest.mock("../../context/AuthContext", () => ({ useAuth: () => ({ login: mockLogin }) }));
jest.mock("../../hooks/usePublicConfig", () => ({ usePublicConfig: () => ({ registration: "open" }) }));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});
// The antd form renders slowly in jsdom.
jest.setTimeout(20000);
beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.useRealTimers());

const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
const limited = (headers: Record<string, string>) =>
  new AxiosError("Request failed", "ERR_BAD_REQUEST", config, undefined, {
    status: 429, statusText: "", headers, config, data: { detail: "Too many failed login attempts." },
  });

function renderLogin() {
  render(
    <App>
      <TestRouter initialEntries={["/login"]}>
        <Routes><Route path="/login" element={<LoginPage />} /></Routes>
      </TestRouter>
    </App>,
  );
}

async function submit(username = "alice") {
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: username } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong-pass" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
  await waitFor(() => expect(mockLogin).toHaveBeenCalled());
}

it("a long wait shows the minutes and the reset link, and Sign In stays enabled", async () => {
  mockLogin.mockRejectedValue(limited({ "retry-after": "2580" }));
  renderLogin();
  await submit();
  expect(await screen.findByText("Too many login attempts. Try again in 43 min.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Reset your password" })).toHaveAttribute("href", "/forgot-password");
  await waitFor(() => expect(screen.getByRole("button", { name: "Sign In" })).toBeEnabled());
});

it("a short wait shows seconds and no reset link", async () => {
  mockLogin.mockRejectedValue(limited({ "retry-after": "40" }));
  renderLogin();
  await submit();
  expect(await screen.findByText("Too many login attempts. Try again in 40 seconds.")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Reset your password" })).toBeNull();
});

it("no Retry-After keeps the old message and shows no notice", async () => {
  mockLogin.mockRejectedValue(limited({}));
  renderLogin();
  await submit();
  expect(await screen.findByText("Too many login attempts. Please wait a moment and try again.")).toBeInTheDocument();
  expect(screen.queryByText(/Try again in/)).toBeNull();
});

it("the notice counts down and goes when the wait is over", async () => {
  jest.useFakeTimers();
  mockLogin.mockRejectedValue(limited({ "retry-after": "2580" }));
  renderLogin();
  await submit();
  expect(await screen.findByText("Too many login attempts. Try again in 43 min.")).toBeInTheDocument();
  act(() => {
    jest.advanceTimersByTime(10 * 60_000);
  });
  expect(screen.getByText("Too many login attempts. Try again in 33 min.")).toBeInTheDocument();
  act(() => {
    jest.advanceTimersByTime(33 * 60_000);
  });
  expect(screen.queryByText(/Try again in/)).toBeNull();
});

it("editing the username removes the notice", async () => {
  mockLogin.mockRejectedValue(limited({ "retry-after": "2580" }));
  renderLogin();
  await submit();
  expect(await screen.findByText(/Try again in 43 min/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "alicia" } });
  expect(screen.queryByText(/Try again in/)).toBeNull();
});
