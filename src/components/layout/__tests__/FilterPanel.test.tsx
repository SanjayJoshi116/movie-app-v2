import { fireEvent, render, screen } from "@testing-library/react";
import { FilterPanel } from "../FilterPanel";

// browse-filters: the panel's genre picks are only ever the browsed type's.

const mockSetIncludeAdult = jest.fn();
let appliedGenres: number[] = [];
jest.mock("../../../context/UIContext", () => ({
  useUIContext: () => ({
    includeAdult: false,
    setIncludeAdult: mockSetIncludeAdult,
  }),
}));

// my-services: none saved unless a test says so.
let mockServices: { services: { providerId: number }[]; loading: boolean; error: unknown };
jest.mock("../../../hooks/useMyServices", () => ({ useMyServices: () => mockServices }));

jest.setTimeout(20_000);

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

const ACTION_MOVIE_ONLY = 28; // TV uses 10759 "Action & Adventure"
const COMEDY_BOTH = 35;

beforeEach(() => {
  jest.clearAllMocks();
  mockServices = { services: [], loading: false, error: null };
});

function renderPanel(isMovie: boolean, onApply: (...args: unknown[]) => void = () => undefined, open = true) {
  const ui = (o: boolean) => (
    <FilterPanel
      open={o}
      onClose={() => undefined}
      isMovie={isMovie}
      appliedFilters={null}
      appliedSortBy="popularity.desc"
      appliedGenres={appliedGenres}
      onApply={onApply}
      onReset={() => undefined}
    />
  );
  const view = render(ui(open));
  return { ...view, setOpen: (o: boolean) => view.rerender(ui(o)) };
}

it("opening for TV with a movie-only genre applied seeds no genre, and Apply sends none", async () => {
  appliedGenres = [ACTION_MOVIE_ONLY];
  const onApply = jest.fn();
  renderPanel(false, onApply);
  fireEvent.click(await screen.findByRole("button", { name: /apply/i }));
  expect(onApply.mock.calls[0][2]).toEqual([]);
});

it("keeps a genre both types share", async () => {
  appliedGenres = [ACTION_MOVIE_ONLY, COMEDY_BOTH];
  const onApply = jest.fn();
  renderPanel(false, onApply);
  await screen.findByText("Comedy");
  fireEvent.click(screen.getByRole("button", { name: /apply/i }));
  expect(onApply.mock.calls[0][2]).toEqual([COMEDY_BOTH]);
});

it("the adult switch is a draft: closing without Apply changes nothing", async () => {
  appliedGenres = [];
  const { setOpen } = renderPanel(true);
  const sw = await screen.findByRole("switch", { name: "Include Adult Content" });
  fireEvent.click(sw);
  expect(sw).toBeChecked();
  expect(mockSetIncludeAdult).not.toHaveBeenCalled();
  setOpen(false);
  setOpen(true);
  expect(screen.getByRole("switch", { name: "Include Adult Content" })).not.toBeChecked();
});

it("Apply sends the adult setting together with the other filters", async () => {
  appliedGenres = [];
  const onApply = jest.fn();
  renderPanel(true, onApply);
  fireEvent.click(await screen.findByRole("switch", { name: "Include Adult Content" }));
  fireEvent.change(screen.getByLabelText("Min TMDB Rating (0–10)"), { target: { value: "7" } });
  fireEvent.click(screen.getByRole("button", { name: /apply/i }));
  expect(mockSetIncludeAdult).toHaveBeenCalledWith(true);
  expect(onApply).toHaveBeenCalledTimes(1);
  expect(onApply.mock.calls[0][0]).toMatchObject({ includeAdult: true, minRating: "7" });
});

it("labels every field and swaps a backwards year range on Apply", async () => {
  appliedGenres = [];
  const onApply = jest.fn();
  renderPanel(true, onApply);
  for (const label of ["From", "To", "Min TMDB Rating (0–10)", "Language", "Min", "Max", "Sort By"]) {
    expect(await screen.findByLabelText(label)).toBeInTheDocument();
  }
  fireEvent.change(screen.getByLabelText("From"), { target: { value: "2020" } });
  fireEvent.change(screen.getByLabelText("To"), { target: { value: "1990" } });
  fireEvent.click(screen.getByRole("button", { name: /apply/i }));
  expect(onApply.mock.calls[0][0]).toMatchObject({ yearFrom: "1990", yearTo: "2020" });
});

// my-services
it("can't filter by services when none are saved, and says where to add them", async () => {
  renderPanel(true);
  expect(await screen.findByRole("switch", { name: "On my services" })).toBeDisabled();
  expect(screen.getByText(/Add the services you have in Edit Profile/)).toBeInTheDocument();
});

it("applies On my services", async () => {
  mockServices = { services: [{ providerId: 8 }], loading: false, error: null };
  appliedGenres = [];
  const onApply = jest.fn();
  renderPanel(true, onApply);
  fireEvent.click(await screen.findByRole("switch", { name: "On my services" }));
  fireEvent.click(screen.getByRole("button", { name: /apply/i }));
  expect(onApply.mock.calls[0][0]).toMatchObject({ onMyServices: true });
});

it("a genre can be picked with the keyboard", async () => {
  appliedGenres = [];
  const onApply = jest.fn();
  renderPanel(true, onApply);
  const comedy = await screen.findByRole("button", { name: "Comedy" });
  comedy.focus();
  expect(comedy).toHaveFocus();
  fireEvent.keyDown(comedy, { key: "Enter" });
  expect(comedy).toHaveAttribute("aria-pressed", "true");
  fireEvent.keyDown(comedy, { key: " " });
  expect(comedy).toHaveAttribute("aria-pressed", "false");
  fireEvent.keyDown(comedy, { key: " " });
  fireEvent.click(screen.getByRole("button", { name: /apply/i }));
  expect(onApply.mock.calls[0][2]).toEqual([COMEDY_BOTH]);
});
