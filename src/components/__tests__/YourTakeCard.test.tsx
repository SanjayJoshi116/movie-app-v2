import { fireEvent, render, screen } from "@testing-library/react";
import { YourTakeCard } from "../YourTakeCard";
import { ReviewsSection } from "../ReviewsSection";
import { formatDateInTz } from "../../utils/formatDate";
import type { RatingEntry } from "../../types";

// your-take-card: title-details "A detail page shows the user's own take".

jest.setTimeout(20_000);

// The day comes from the instant in the device's zone (formatDate.test.ts
// covers the zone math); here, only that the card asks for exactly that.
jest.mock("../../utils/formatDate", () => ({
  ...jest.requireActual("../../utils/formatDate"),
  formatDateInTz: jest.fn(),
}));

const RATED_AT = "2026-10-06T23:30:00Z";
const rating = (over: Partial<RatingEntry> = {}): RatingEntry => ({
  id: 550, type: "movie", title: "Fight Club", userRating: 8, review: "Still holds up.", ratedAt: RATED_AT, ...over,
});

beforeEach(() => {
  (formatDateInTz as jest.Mock).mockReturnValue("06-10-2026");
});

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

describe("YourTakeCard", () => {
  it("shows the score, the review and the device's day of the rating", () => {
    render(<YourTakeCard rating={rating()} onEdit={jest.fn()} />);
    expect(screen.getByRole("heading", { name: "Your take" })).toBeInTheDocument();
    expect(screen.getByText("8/10", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Still holds up.")).toBeInTheDocument();
    expect(screen.getByText("Rated 06-10-2026")).toBeInTheDocument();
    expect(formatDateInTz).toHaveBeenCalledWith(RATED_AT);
  });

  it("Edit opens the rating dialog", () => {
    const onEdit = jest.fn();
    render(<YourTakeCard rating={rating()} onEdit={onEdit} />);
    fireEvent.click(screen.getByRole("button", { name: /Edit your rating$/ }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("says how the score compares with TMDB's, and follows a changed rating", () => {
    const { rerender } = render(
      <YourTakeCard rating={rating({ userRating: 9 })} tmdbScore={6.8} tmdbVotes={500} onEdit={jest.fn()} />,
    );
    expect(screen.getByText("2.2 above TMDB's 6.8")).toBeInTheDocument();
    rerender(<YourTakeCard rating={rating({ userRating: 5 })} tmdbScore={6.8} tmdbVotes={500} onEdit={jest.fn()} />);
    expect(screen.getByText("1.8 below TMDB's 6.8")).toBeInTheDocument();
  });

  it("makes no comparison without votes", () => {
    render(<YourTakeCard rating={rating()} tmdbScore={0} tmdbVotes={0} onEdit={jest.fn()} />);
    expect(screen.getByText("8/10", { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(/TMDB's/)).toBeNull();
  });

  it("offers to add a review when there is none, with no empty text", () => {
    const onEdit = jest.fn();
    render(<YourTakeCard rating={rating({ review: "   " })} onEdit={onEdit} />);
    expect(screen.queryByRole("button", { name: /Edit your rating$/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Add a review$/ }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});

describe("ReviewsSection", () => {
  const TMDB = [{ id: "r1", author: "Critic", content: "A TMDB review." }];

  it("is hidden with neither a take nor TMDB reviews", () => {
    const { container } = render(<ReviewsSection reviews={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows for the user's take alone", () => {
    render(<ReviewsSection reviews={[]} yourTake={<YourTakeCard rating={rating()} onEdit={jest.fn()} />} />);
    expect(screen.getByRole("heading", { name: "Reviews" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your take" })).toBeInTheDocument();
  });

  it("puts the user's take before the TMDB reviews", () => {
    render(<ReviewsSection reviews={TMDB} yourTake={<YourTakeCard rating={rating()} onEdit={jest.fn()} />} />);
    const take = screen.getByRole("heading", { name: "Your take" });
    const critic = screen.getByText("Critic");
    expect(take.compareDocumentPosition(critic) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
