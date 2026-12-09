import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import TmdbStatusNotice, { TMDB_SAVED_NOTICE, TMDB_UNREACHABLE_NOTICE } from "../TmdbStatusNotice";
import { markTmdbLive, markTmdbSaved, markTmdbUnreachable } from "../../utils/tmdbStatus";

beforeEach(() => act(() => markTmdbLive()));
afterAll(() => act(() => markTmdbLive()));

test("shows nothing while TMDB data is live", () => {
  render(<TmdbStatusNotice />);
  expect(screen.queryByText(TMDB_SAVED_NOTICE)).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

test("shows one notice, in a polite live region, while data is saved, and hides it once live", () => {
  render(<TmdbStatusNotice />);
  act(() => markTmdbSaved());
  act(() => markTmdbSaved());
  expect(screen.getAllByText(TMDB_SAVED_NOTICE)).toHaveLength(1);
  expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  act(() => markTmdbLive());
  expect(screen.queryByText(TMDB_SAVED_NOTICE)).not.toBeInTheDocument();
});

test("says pages can't load, not that saved data is shown, when nothing was saved", () => {
  render(<TmdbStatusNotice />);
  act(() => markTmdbUnreachable());
  expect(screen.getByText(TMDB_UNREACHABLE_NOTICE)).toBeInTheDocument();
  expect(screen.queryByText(TMDB_SAVED_NOTICE)).not.toBeInTheDocument();
  act(() => markTmdbSaved());
  expect(screen.getByText(TMDB_SAVED_NOTICE)).toBeInTheDocument();
});

test("a closed notice stays closed until TMDB is live and then saved again", async () => {
  render(<TmdbStatusNotice />);
  act(() => markTmdbSaved());
  fireEvent.click(screen.getByRole("button", { name: /close/i }));
  await waitFor(() => expect(screen.queryByText(TMDB_SAVED_NOTICE)).not.toBeInTheDocument());
  act(() => markTmdbSaved());
  expect(screen.queryByText(TMDB_SAVED_NOTICE)).not.toBeInTheDocument();
  act(() => markTmdbLive());
  act(() => markTmdbSaved());
  expect(screen.getByText(TMDB_SAVED_NOTICE)).toBeInTheDocument();
});
