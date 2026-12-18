import React from "react";
import { act, render, screen } from "@testing-library/react";
import { useNavigate, type NavigateFunction } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import { fetchPopularPeople, searchPeople } from "../../api/tmdb";
import { useUIContext } from "../../context/UIContext";
import PeoplePage from "../PeoplePage";

jest.mock("../../api/tmdb", () => ({ __esModule: true, fetchPopularPeople: jest.fn(), searchPeople: jest.fn() }));
jest.mock("../../context/UIContext", () => ({ useUIContext: jest.fn() }));
jest.mock("../../components/PersonCard", () => ({ person }: { person: { name: string } }) => <div>{person.name}</div>);

// Timed out at the 5 s default on a loaded run.
jest.setTimeout(20_000);

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
  (window as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
    observe() {} unobserve() {} disconnect() {}
  };
});

it("says no one matches a search with no results", async () => {
  // The page's own term comes from its URL, never the app-wide search term.
  (useUIContext as jest.Mock).mockReturnValue({ searchTerm: "ignored", includeAdult: false });
  (searchPeople as jest.Mock).mockResolvedValue({ data: { results: [], total_pages: 0 } });
  render(<TestRouter initialEntries={["/people?q=zzqx"]}><PeoplePage /></TestRouter>);
  expect(await screen.findByText('No people match "zzqx".')).toBeInTheDocument();
  expect(fetchPopularPeople).not.toHaveBeenCalled();
});

it("shows popular people when only the app-wide search term is set", async () => {
  (useUIContext as jest.Mock).mockReturnValue({ searchTerm: "batman", includeAdult: false });
  (fetchPopularPeople as jest.Mock).mockResolvedValue({ data: { results: [], total_pages: 0 } });
  render(<TestRouter initialEntries={["/people"]}><PeoplePage /></TestRouter>);
  expect(await screen.findByText("Popular People")).toBeInTheDocument();
  expect(searchPeople).not.toHaveBeenCalledWith("batman", expect.anything(), expect.anything());
});

// browse-filters: the field follows ?q= when it changes other than by typing.
it("empties the field when the address drops the term", async () => {
  (useUIContext as jest.Mock).mockReturnValue({ searchTerm: "", includeAdult: false });
  (searchPeople as jest.Mock).mockResolvedValue({ data: { results: [], total_pages: 0 } });
  (fetchPopularPeople as jest.Mock).mockResolvedValue({ data: { results: [], total_pages: 0 } });
  let navigate!: NavigateFunction;
  function Grab() { navigate = useNavigate(); return null; }
  render(<TestRouter initialEntries={["/people?q=nolan"]}><Grab /><PeoplePage /></TestRouter>);
  const field = screen.getByRole("searchbox", { name: "Search for people" });
  expect(field).toHaveValue("nolan");
  act(() => navigate("/people"));
  expect(await screen.findByText("Popular People")).toBeInTheDocument();
  expect(field).toHaveValue("");
});
