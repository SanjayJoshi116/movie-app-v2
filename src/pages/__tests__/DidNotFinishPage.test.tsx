import { render, screen } from "@testing-library/react";
import { TestRouter } from "../../testUtils/TestRouter";
import { AbandonedContext } from "../../context/AbandonedContext";
import DidNotFinishPage from "../DidNotFinishPage";

// did-not-finish: the shelf page's load states.

jest.mock("../../components/SkeletonCard", () => ({ __esModule: true, default: () => <div data-testid="skeleton" /> }));
jest.mock("../../hooks/useToast", () => {
  const toast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showWarning: jest.fn() };
  return { useToast: () => toast };
});

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});
beforeEach(() => sessionStorage.clear());

const base = { abandoned: [], isLoading: false, hasLoaded: true, error: null, reload: jest.fn(), remove: jest.fn(), add: jest.fn() };
const renderPage = (value: object) => render(
  <TestRouter>
    <AbandonedContext.Provider value={{ ...base, ...value } as never}><DidNotFinishPage /></AbandonedContext.Provider>
  </TestRouter>,
);

it("shows a skeleton while loading", () => {
  renderPage({ isLoading: true, hasLoaded: false });
  expect(screen.getByTestId("skeleton")).toBeInTheDocument();
});

it("shows the error with a retry", () => {
  renderPage({ error: new Error("down"), hasLoaded: false });
  expect(screen.getByText("Couldn't load your Didn't finish shelf")).toBeInTheDocument();
});

it("says how to add a title when empty", () => {
  renderPage({});
  expect(screen.getByText(/open it and choose Didn't finish/)).toBeInTheDocument();
});

it("lists the shelf with a remove button named for each title", () => {
  renderPage({ abandoned: [
    { id: 550, type: "movie", title: "Fight Club", posterPath: null, voteAverage: 8.4, abandonedAt: "2024-03-01T10:00:00Z" },
  ] });
  expect(screen.getByText("Didn't finish (1)")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Remove from Didn't finish: Fight Club" })).toBeInTheDocument();
});
