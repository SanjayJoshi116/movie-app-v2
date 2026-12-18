import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route, Routes, useLocation, useNavigate } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import { findByImdbId, searchMovies, searchPeople, searchTV } from "../../api/tmdb";
import { UIProvider } from "../../context/UIContext";
import SearchBox from "../../components/SearchBox";
import SearchPage from "../SearchPage";

// paste-link: a link from another site pasted into the search.

jest.setTimeout(20_000);

jest.mock("../../api/tmdb", () => ({
  __esModule: true,
  findByImdbId: jest.fn(), searchMovies: jest.fn(), searchTV: jest.fn(), searchPeople: jest.fn(),
}));
// The results grids have their own tests; here only what was searched counts.
jest.mock("../../components/MediaCard", () => ({ __esModule: true, default: () => <div>card</div> }));

const mockFind = findByImdbId as jest.Mock;
const NOTHING = { data: { results: [], total_pages: 1 } };
const RECENTS = "cinedb_recent_searches";

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
  window.scrollTo = jest.fn();
});

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  [searchMovies, searchTV, searchPeople].forEach((fn) => (fn as jest.Mock).mockResolvedValue(NOTHING));
});

function Where() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output aria-label="Address">{pathname + search}</output>
      {/* eslint-disable-next-line no-restricted-syntax -- stands in for the browser's own Back */}
      <button onClick={() => navigate(-1)}>Browser back</button>
    </>
  );
}

const renderApp = (entry = "/stats") =>
  render(
    <UIProvider>
      <TestRouter initialEntries={[entry]}>
        <SearchBox slashKey />
        <Where />
        <Routes>
          <Route path="/search" element={<SearchPage />} />
          <Route path="*" element={<div>Another page</div>} />
        </Routes>
      </TestRouter>
    </UIProvider>,
  );

const box = () => screen.getByRole("searchbox", { name: "Search for movies or shows" });
const address = () => screen.getByLabelText("Address").textContent;

function searchFor(text: string) {
  fireEvent.change(box(), { target: { value: text } });
  fireEvent.keyDown(box(), { key: "Enter", code: "Enter", keyCode: 13 });
  // The input ignores Enter until the key is released.
  fireEvent.keyUp(box(), { key: "Enter", code: "Enter", keyCode: 13 });
}

it("opens a TMDB link's page, with Back returning to the page before", async () => {
  renderApp();
  searchFor("https://www.themoviedb.org/movie/550-fight-club");
  await waitFor(() => expect(address()).toBe("/movie/550"));
  expect(searchMovies).not.toHaveBeenCalled();
  expect(mockFind).not.toHaveBeenCalled();
  expect(box()).toHaveValue("");
  expect(window.localStorage.getItem(RECENTS) ?? "[]").toBe("[]");

  fireEvent.click(screen.getByRole("button", { name: "Browser back" }));
  await waitFor(() => expect(address()).toBe("/stats"));
});

it("looks an IMDb link up and opens the match", async () => {
  mockFind.mockResolvedValue({ data: { movie_results: [{ id: 550 }] } });
  renderApp("/search?q=https%3A%2F%2Fwww.imdb.com%2Ftitle%2Ftt0137523%2F");
  expect(screen.getByRole("status", { name: "Looking up the IMDb link" })).toBeInTheDocument();
  await waitFor(() => expect(address()).toBe("/movie/550"));
  expect(mockFind).toHaveBeenCalledWith("tt0137523");
  expect(searchMovies).not.toHaveBeenCalled();
  expect(box()).toHaveValue("");
});

it("says when TMDB has no match, without searching for the address", async () => {
  mockFind.mockResolvedValue({ data: { movie_results: [] } });
  renderApp("/search?q=tt9999999");
  expect(await screen.findByText("TMDB has no match for this IMDb link")).toBeInTheDocument();
  expect(searchMovies).not.toHaveBeenCalled();
});

it("shows an error with Retry when the lookup fails", async () => {
  mockFind.mockRejectedValueOnce(new Error("down")).mockResolvedValue({ data: { tv_results: [{ id: 1396 }] } });
  renderApp("/search?q=tt0903747");
  expect(await screen.findByText("Couldn't look up this IMDb link")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Retry$/ }));
  await waitFor(() => expect(address()).toBe("/tv/1396"));
  expect(mockFind).toHaveBeenCalledTimes(2);
});

it("a second link pasted during a lookup wins", async () => {
  let answerFirst: (value: unknown) => void = () => {};
  mockFind.mockImplementation((id: string) => (id === "tt0000001"
    ? new Promise((resolve) => { answerFirst = resolve; })
    : new Promise(() => {})));
  renderApp("/search?q=tt0000001");
  searchFor("tt0000002");
  await waitFor(() => expect(mockFind).toHaveBeenCalledWith("tt0000002"));
  await act(async () => { answerFirst({ data: { movie_results: [{ id: 1 }] } }); });
  expect(address()).toBe("/search?q=tt0000002");
});

it("searches the words of a Letterboxd or JustWatch link", async () => {
  renderApp();
  searchFor("https://letterboxd.com/film/the-thing-1982/");
  await waitFor(() => expect(address()).toBe("/search?q=the+thing&tab=movies"));
  await waitFor(() => expect(searchMovies).toHaveBeenCalledWith("the thing", 1, false));
  expect(box()).toHaveValue("the thing");

  searchFor("https://www.justwatch.com/us/tv-show/severance");
  await waitFor(() => expect(address()).toBe("/search?q=severance&tab=tv"));
  await waitFor(() => expect(searchTV).toHaveBeenCalledWith("severance", 1, false));
});

it("searches any other address as text", async () => {
  renderApp();
  searchFor("https://example.com/movie/550");
  await waitFor(() => expect(searchMovies).toHaveBeenCalledWith("https://example.com/movie/550", 1, false));
  expect(box()).toHaveValue("https://example.com/movie/550");
  expect(window.localStorage.getItem(RECENTS)).toContain("example.com");
});

describe("a share from another app (installable-app)", () => {
  const share = (params: Record<string, string>) => `/search?${new URLSearchParams(params)}`;

  it("opens the title of a link inside the shared text", async () => {
    mockFind.mockResolvedValue({ data: { movie_results: [{ id: 550 }] } });
    renderApp(share({ q: "Check out Fight Club (1999) on IMDb https://www.imdb.com/title/tt0137523/" }));
    await waitFor(() => expect(address()).toBe("/movie/550"));
    expect(mockFind).toHaveBeenCalledWith("tt0137523");
  });

  it("reads a link passed as url when there is no text, and drops it from the address", async () => {
    renderApp(share({ q: "", url: "https://www.themoviedb.org/movie/550-fight-club" }));
    await waitFor(() => expect(address()).toBe("/movie/550"));
    expect(searchMovies).not.toHaveBeenCalled();
  });

  it("searches the text when both are given, and drops the url", async () => {
    renderApp(share({ q: "Severance", url: "https://example.com/elsewhere" }));
    await waitFor(() => expect(address()).toBe("/search?q=Severance"));
    await waitFor(() => expect(searchMovies).toHaveBeenCalledWith("Severance", 1, false));
    expect(searchMovies).not.toHaveBeenCalledWith(expect.stringContaining("example.com"), expect.anything(), expect.anything());
  });
});

describe("the / key", () => {
  let rects: jest.SpyInstance;
  // jsdom lays nothing out: say whether the box is shown.
  const showBox = (shown: boolean) => rects.mockReturnValue((shown ? [{}] : []) as unknown as DOMRectList);

  beforeEach(() => {
    rects = jest.spyOn(Element.prototype, "getClientRects");
    showBox(true);
  });
  afterEach(() => rects.mockRestore());

  const press = (target: Element, init: object = {}) => fireEvent.keyDown(target, { key: "/", ...init });

  it("focuses the box and doesn't type itself", () => {
    renderApp();
    expect(press(document.body)).toBe(false); // default prevented
    expect(box()).toHaveFocus();
  });

  it("is typed in a field, and ignored with a modifier, in a dialog or when already handled", () => {
    renderApp();
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    const field = document.createElement("input");
    const inDialog = document.createElement("button");
    dialog.append(inDialog);
    document.body.append(field, dialog);
    expect(press(field)).toBe(true);
    expect(press(inDialog)).toBe(true);
    expect(press(document.body, { ctrlKey: true })).toBe(true);
    expect(press(document.body, { repeat: true })).toBe(true);
    expect(box()).not.toHaveFocus();
    field.remove();
    dialog.remove();
  });

  it("is left to the browser while the box is hidden", () => {
    renderApp();
    showBox(false);
    expect(press(document.body)).toBe(true);
    expect(box()).not.toHaveFocus();
  });
});
