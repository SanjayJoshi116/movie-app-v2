import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { DevicesTab } from "../DevicesTab";
import { endOtherSessions, endSession, getSessions } from "../../api/userApi";
import type { SessionDTO } from "../../types/domain";

// signed-in-devices: Edit Profile's Devices tab.

const mockShowSuccess = jest.fn();
const mockShowError = jest.fn();
jest.mock("../../hooks/useToast", () => ({
  useToast: () => ({ showSuccess: mockShowSuccess, showError: mockShowError, showInfo: jest.fn() }),
}));
jest.mock("../../api/userApi", () => ({
  __esModule: true,
  getSessions: jest.fn(),
  endSession: jest.fn(),
  endOtherSessions: jest.fn(),
  currentSessionGeneration: () => 1,
  isCurrentSession: () => true,
}));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});
jest.setTimeout(20000);

const LAPTOP: SessionDTO = {
  id: "aaa", device: "Chrome on Windows", signedInAt: "2026-12-01T10:00:00+00:00",
  lastActiveAt: "2026-12-08T09:00:00+00:00", current: true,
};
const PHONE: SessionDTO = {
  id: "bbb", device: "Safari on iOS", signedInAt: "2026-11-20T10:00:00+00:00",
  lastActiveAt: "2026-12-07T09:00:00+00:00", current: false,
};
const OLD: SessionDTO = { id: null, device: "Unknown device", signedInAt: null, lastActiveAt: "2026-12-06T09:00:00+00:00", current: false };

const answer = (sessions: SessionDTO[]) => ({ data: { sessions } });

function openTab(onBusyChange = jest.fn()) {
  render(<DevicesTab onBusyChange={onBusyChange} />);
  return onBusyChange;
}

async function confirm(okName: RegExp) {
  const ok = await screen.findByRole("button", { name: okName });
  fireEvent.click(ok);
}

beforeEach(() => {
  (getSessions as jest.Mock).mockResolvedValue(answer([LAPTOP, PHONE, OLD]));
});

it("lists each session with its dates and marks this device without a sign-out control", async () => {
  openTab();
  const list = await screen.findByRole("list", { name: "Signed-in devices" });
  const rows = within(list).getAllByRole("listitem");
  expect(rows).toHaveLength(3);
  const [laptop, phone, old] = rows as [HTMLElement, HTMLElement, HTMLElement];
  expect(within(laptop).getByText("Chrome on Windows")).toBeInTheDocument();
  expect(within(laptop).getByText("This device")).toBeInTheDocument();
  expect(within(laptop).getByText("Signed in 01-12-2026, last active 08-12-2026")).toBeInTheDocument();
  expect(within(laptop).queryByRole("button")).toBeNull();
  expect(within(phone).getByRole("button", { name: "Sign out Safari on iOS" })).toBeInTheDocument();
  // A pre-naming session: no id, so only "all others" can end it.
  expect(within(old).getByText("Unknown device")).toBeInTheDocument();
  expect(within(old).getByText(/Sign-in date unknown/)).toBeInTheDocument();
  expect(within(old).queryByRole("button")).toBeNull();
  expect(screen.getByText(/can keep working for up to an hour/)).toBeInTheDocument();
});

it("signing out one device holds the dialog, reloads the list and then says so", async () => {
  (endSession as jest.Mock).mockResolvedValue({ status: 204 });
  const onBusyChange = openTab();
  fireEvent.click(await screen.findByRole("button", { name: "Sign out Safari on iOS" }));
  (getSessions as jest.Mock).mockResolvedValue(answer([LAPTOP, OLD]));
  await confirm(/^Sign out$/);
  await waitFor(() => expect(mockShowSuccess).toHaveBeenCalledWith("Signed out Safari on iOS."));
  expect(endSession).toHaveBeenCalledWith("bbb");
  expect(onBusyChange).toHaveBeenCalledWith(true);
  await waitFor(() => expect(screen.queryByText("Safari on iOS")).toBeNull());
  expect(getSessions).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(false));
});

it("signing out all others reports the count and reloads", async () => {
  (endOtherSessions as jest.Mock).mockResolvedValue({ data: { ended: 2 } });
  openTab();
  fireEvent.click(await screen.findByRole("button", { name: /Sign out all other devices/ }));
  (getSessions as jest.Mock).mockResolvedValue(answer([LAPTOP]));
  await confirm(/Sign out others/);
  await waitFor(() => expect(mockShowSuccess).toHaveBeenCalledWith("Signed out 2 other devices."));
  await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
  expect(screen.getByRole("button", { name: /Sign out all other devices/ })).toBeDisabled();
});

it("a failed load shows an error with Retry, never an empty list", async () => {
  (getSessions as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  openTab();
  expect(await screen.findByText("Couldn't load your devices")).toBeInTheDocument();
  expect(screen.queryByRole("list", { name: "Signed-in devices" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Retry/ }));
  expect(await screen.findByText("Safari on iOS")).toBeInTheDocument();
});

it("a failed sign-out shows an error and leaves the list as it was", async () => {
  (endSession as jest.Mock).mockRejectedValue(new Error("boom"));
  openTab();
  fireEvent.click(await screen.findByRole("button", { name: "Sign out Safari on iOS" }));
  await confirm(/^Sign out$/);
  await waitFor(() => expect(mockShowError).toHaveBeenCalledWith("Couldn't sign out that device. Try again."));
  expect(mockShowSuccess).not.toHaveBeenCalled();
  expect(screen.getByText("Safari on iOS")).toBeInTheDocument();
  expect(getSessions).toHaveBeenCalledTimes(1);
});

it("signing out one device doesn't show the bulk button as running", async () => {
  let finish: (v: unknown) => void = () => {};
  (endSession as jest.Mock).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  openTab();
  fireEvent.click(await screen.findByRole("button", { name: "Sign out Safari on iOS" }));
  await confirm(/^Sign out$/);
  const bulk = screen.getByRole("button", { name: /Sign out all other devices/ });
  await waitFor(() => expect(bulk).toBeDisabled());
  expect(bulk).not.toHaveClass("ant-btn-loading");
  finish({ status: 204 });
  await waitFor(() => expect(mockShowSuccess).toHaveBeenCalled());
});

it("offers no bulk sign-out while this device isn't in the list", async () => {
  (getSessions as jest.Mock).mockResolvedValue(answer([PHONE, OLD]));
  openTab();
  expect(await screen.findByRole("button", { name: /Sign out all other devices/ })).toBeDisabled();
});
