import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { getFollowSuggestions } from "../../api/userApi";
import { useFollowedPeople } from "../../hooks/useFollowedPeople";
import type { FollowSuggestionDTO, HiddenSuggestionDTO } from "../../types/domain";
import { FollowSuggestions } from "../FollowSuggestions";

// follow-suggestions: "People you keep seeing" on the Following page.

jest.setTimeout(20_000);

const mockToast = { showError: jest.fn(), showSuccess: jest.fn(), showInfo: jest.fn(), showUndo: jest.fn() };

jest.mock("../../api/userApi", () => ({
  __esModule: true,
  getFollowSuggestions: jest.fn(),
  currentSessionGeneration: () => 1,
  isCurrentSession: () => true,
  SessionEndedError: class extends Error {},
}));
jest.mock("../../hooks/useFollowedPeople", () => ({ useFollowedPeople: jest.fn() }));
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));

const mockGet = getFollowSuggestions as jest.Mock;
const mockFollowed = useFollowedPeople as jest.Mock;
const follow = jest.fn();

const suggestion = (personId: number, count = 5): FollowSuggestionDTO => ({
  personId, name: `Actor ${personId}`, profilePath: null, count,
});

function hiddenState(hidden: HiddenSuggestionDTO[] = []) {
  return { hidden, loading: false, error: false, retry: jest.fn(), hide: jest.fn(), unhide: jest.fn() };
}

function setFollowed(ids: number[]) {
  mockFollowed.mockReturnValue({
    followed: ids.map((personId) => ({ personId })),
    isFollowing: (id: number) => ids.includes(id),
    follow, unfollow: jest.fn(), loading: false, error: false,
  });
}

const renderSection = (hiddenPeople = hiddenState()) =>
  render(<MemoryRouter><FollowSuggestions hiddenPeople={hiddenPeople} /></MemoryRouter>);

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  setFollowed([]);
  follow.mockResolvedValue(undefined);
  mockGet.mockResolvedValue({ data: [suggestion(1, 14), suggestion(2, 3)] });
});

it("shows each suggestion with how many watched titles it's in", async () => {
  renderSection();
  expect(await screen.findByRole("heading", { name: "People you keep seeing" })).toBeInTheDocument();
  expect(screen.getByText("In 14 titles you've watched")).toBeInTheDocument();
  expect(screen.getByText("In 3 titles you've watched")).toBeInTheDocument();
});

it("shows nothing when there are no suggestions", async () => {
  mockGet.mockResolvedValue({ data: [] });
  const { container } = renderSection();
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByLabelText("Loading suggestions")).not.toBeInTheDocument());
  expect(container).toBeEmptyDOMElement();
});

it("says a failed load failed, and retries", async () => {
  mockGet.mockRejectedValueOnce(new Error("down"));
  renderSection();
  fireEvent.click(await screen.findByRole("button", { name: /retry/i }));
  expect(await screen.findByText("In 14 titles you've watched")).toBeInTheDocument();
  expect(mockGet).toHaveBeenCalledTimes(2);
});

it("follows with the acting scope", async () => {
  renderSection();
  fireEvent.click(await screen.findByRole("button", { name: /(^| )Follow Actor 1$/ }));
  await waitFor(() => expect(follow).toHaveBeenCalledWith(1, "Actor 1", null, "acting"));
});

it("keeps a suggestion whose follow failed, and says so", async () => {
  follow.mockRejectedValue(new Error("nope"));
  renderSection();
  fireEvent.click(await screen.findByRole("button", { name: /(^| )Follow Actor 1$/ }));
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalled());
  expect(screen.getByText("In 14 titles you've watched")).toBeInTheDocument();
});

it("drops followed and hidden people at once, and refetches", async () => {
  const { rerender } = renderSection();
  await screen.findByText("In 14 titles you've watched");
  setFollowed([1]);
  const hidden = hiddenState([{ id: 9, personId: 2, name: "Actor 2", hiddenAt: "2026-12-17T10:00:00Z" }]);
  rerender(<MemoryRouter><FollowSuggestions hiddenPeople={hidden} /></MemoryRouter>);
  expect(screen.queryByText("In 14 titles you've watched")).not.toBeInTheDocument();
  expect(screen.queryByText("In 3 titles you've watched")).not.toBeInTheDocument();
  await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
});

it("hides a suggestion with Undo", async () => {
  const hiddenPeople = hiddenState();
  hiddenPeople.hide.mockResolvedValue(undefined);
  hiddenPeople.unhide.mockResolvedValue(undefined);
  renderSection(hiddenPeople);
  fireEvent.click(await screen.findByRole("button", { name: "Not interested in Actor 1" }));
  await waitFor(() => expect(hiddenPeople.hide).toHaveBeenCalledWith(1, "Actor 1"));
  expect(mockToast.showUndo).toHaveBeenCalledWith("Won't suggest Actor 1 again", "person-1", expect.any(Function));
  act(() => { mockToast.showUndo.mock.calls[0][2](); });
  expect(hiddenPeople.unhide).toHaveBeenCalledWith(1);
});
