import { fireEvent, render, screen } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import NotificationBell from "../NotificationBell";
import type { NewReleaseNotification } from "../../api/userApi";

// follow-role-scopes: a bell item names the person's role beside their name, as plain text.

const item = (overrides: Partial<NewReleaseNotification>): NewReleaseNotification => ({
  kind: "release", id: 1, type: "movie", title: "New One", posterPath: null, releaseDate: "2026-10-01",
  personName: "Greta Gerwig", role: "Director", isUnread: false, ...overrides,
});

const mockState = { items: [] as NewReleaseNotification[], unreadCount: 0, hasError: false, markSeen: jest.fn() };
jest.mock("../../hooks/useNotifications", () => ({ useNotifications: () => mockState }));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

function openBell() {
  render(<TestRouter><NotificationBell /></TestRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
}

it("shows the role next to the person's name", async () => {
  mockState.items = [item({})];
  openBell();
  expect(await screen.findByText("New from Greta Gerwig · Director · 01-10-2026")).toBeInTheDocument();
});

it("leaves the role out when it's unknown", async () => {
  mockState.items = [item({ role: "" })];
  openBell();
  expect(await screen.findByText("New from Greta Gerwig · 01-10-2026")).toBeInTheDocument();
});

it("renders a role as text, never markup", async () => {
  mockState.items = [item({ role: "as <b>Hero</b>" })];
  openBell();
  expect(await screen.findByText("New from Greta Gerwig · as <b>Hero</b> · 01-10-2026")).toBeInTheDocument();
});

describe("show news items (show-news-bell)", () => {
  it("a new episode names it by number and links to its season", async () => {
    mockState.items = [item({ kind: "episode", id: 5, type: "tv", title: "Severance", season: 3, episode: 4, personName: "", role: "" })];
    openBell();
    expect(await screen.findByText("S3E4 is out · 01-10-2026")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Severance/ })).toHaveAttribute("href", "/tv/5?season=3");
  });

  it("a dated season says when it starts and links to it", async () => {
    mockState.items = [item({ kind: "season", id: 5, type: "tv", title: "Severance", season: 4, personName: "", role: "" })];
    openBell();
    expect(await screen.findByText("Season 4 starts 01-10-2026")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Severance/ })).toHaveAttribute("href", "/tv/5?season=4");
  });

  it("a watchlist movie out digitally says so, and when the date is the US one", async () => {
    mockState.items = [
      item({ kind: "digital", id: 7, title: "Dune", personName: "", role: "", usDate: false }),
      item({ kind: "digital", id: 8, title: "Heat", personName: "", role: "", usDate: true }),
    ];
    openBell();
    expect(await screen.findByText("Out to watch at home · 01-10-2026")).toBeInTheDocument();
    expect(screen.getByText("Out to watch at home (US date) · 01-10-2026")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Dune/ })).toHaveAttribute("href", "/movie/7");
  });

  it("a release and news of the same show both show", async () => {
    mockState.items = [
      item({ kind: "release", id: 5, type: "tv", title: "Severance" }),
      item({ kind: "episode", id: 5, type: "tv", title: "Severance", season: 3, episode: 4 }),
    ];
    openBell();
    expect(await screen.findAllByRole("link", { name: /Severance/ })).toHaveLength(2);
  });
});
