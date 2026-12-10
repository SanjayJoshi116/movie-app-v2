import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MutedTitlesSection } from "../MutedTitlesSection";
import { useMutedTitles } from "../../context/MutedTitlesContext";

// mute-notification-items: the Following page's "Hidden from notifications" list.

jest.mock("../../context/MutedTitlesContext", () => ({
  useMutedTitles: jest.fn(),
  useMuteActions: () => ({ mute: jest.fn(), unmute: (...args: unknown[]) => mockUnmute(...args), isMuted: () => false }),
}));
const mockUnmute = jest.fn();
const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showUndo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));

const mockUse = useMutedTitles as jest.Mock;
const base = { muted: [], loading: false, error: false, retry: jest.fn() };

beforeAll(() => {
  // antd's responsive List reads matchMedia, which jsdom lacks.
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => jest.clearAllMocks());

it("says nothing is hidden when empty", () => {
  mockUse.mockReturnValue(base);
  render(<MutedTitlesSection />);
  expect(screen.getByText(/Nothing hidden/)).toBeInTheDocument();
});

it("shows a load error with Retry, not the empty state", () => {
  const retry = jest.fn();
  mockUse.mockReturnValue({ ...base, error: true, retry });
  render(<MutedTitlesSection />);
  expect(screen.queryByText(/Nothing hidden/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Retry/ }));
  expect(retry).toHaveBeenCalled();
});

it("lists titles and unmutes one, named for its title", async () => {
  mockUnmute.mockResolvedValue(undefined);
  mockUse.mockReturnValue({
    ...base,
    muted: [
      { id: 2, mediaId: 20, mediaType: "tv", title: "Reality", mutedAt: "" },
      { id: 1, mediaId: 10, mediaType: "movie", title: "", mutedAt: "" },
    ],
  });
  render(<MutedTitlesSection />);
  expect(screen.getByText("Reality")).toBeInTheDocument();
  expect(screen.getByText("Untitled (#10)")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Unmute: Reality" }));
  await waitFor(() => expect(mockUnmute).toHaveBeenCalledWith(20, "tv"));
  expect(mockToast.showSuccess).toHaveBeenCalledWith("Reality is back in notifications");
});

it("a failed unmute is reported", async () => {
  mockUse.mockReturnValue({
    ...base,
    muted: [{ id: 2, mediaId: 20, mediaType: "tv", title: "Reality", mutedAt: "" }],
  });
  mockUnmute.mockRejectedValue(new Error("x"));
  render(<MutedTitlesSection />);
  fireEvent.click(screen.getByRole("button", { name: "Unmute: Reality" }));
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalledWith("Failed to unmute this title."));
});
