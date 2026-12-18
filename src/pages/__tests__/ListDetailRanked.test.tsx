import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import { UIProvider } from "../../context/UIContext";
import ListDetailPage from "../ListDetailPage";
import type { UserList } from "../../types";

// ranked-lists: the Ranked switch, the rank sort and the move buttons.

jest.setTimeout(20_000);

const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showUndo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));

const mockLists = {
  lists: [] as UserList[], isLoading: false, error: null,
  reloadLists: jest.fn(), deleteList: jest.fn(), updateList: jest.fn(), removeFromList: jest.fn(), clearList: jest.fn(),
  removeManyFromList: jest.fn(), setItemNote: jest.fn(), createList: jest.fn(),
  setRanked: jest.fn(), moveInList: jest.fn(),
};
jest.mock("../../context/useListsContext", () => ({ useListsContext: () => mockLists }));

const TITLES: Record<number, string> = { 1: "Alien", 2: "Heat", 3: "Ronin" };
/** `order` is the API's order; the rank order when ranked. */
const listOf = (order: number[], ranked: boolean): UserList => ({
  id: 5, name: "Top", description: "", createdAt: "2026-01-01T00:00:00Z", ranked,
  items: order.map((n, i) => ({
    id: n, type: "movie", title: TITLES[n]!, posterPath: null, voteAverage: 7,
    addedAt: `2026-01-0${n}T00:00:00Z`, position: ranked ? i + 1 : null,
  })),
});

const page = () => (
  <UIProvider>
    <TestRouter initialEntries={["/lists/5"]}>
      <Routes><Route path="/lists/:id" element={<ListDetailPage />} /></Routes>
    </TestRouter>
  </UIProvider>
);
const cards = () => screen.getAllByRole("article").map((c) => /Alien|Heat|Ronin/.exec(c.textContent ?? "")?.[0]);
const button = (name: string) => screen.getByRole("button", { name });

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

let rerenderPage: () => void;
beforeEach(() => {
  sessionStorage.clear();
  mockLists.lists = [listOf([3, 1, 2], true)];
  mockLists.setRanked.mockResolvedValue(undefined);
  mockLists.moveInList.mockResolvedValue(undefined);
});
function open() {
  const view = render(page());
  rerenderPage = () => view.rerender(page());
}

it("a ranked list opens by rank, numbered, with the ends' buttons off", () => {
  open();
  expect(cards()).toEqual(["Ronin", "Alien", "Heat"]);
  expect(within(screen.getAllByRole("article")[1]!).getByText("2")).toHaveTextContent("Rank 2");
  expect(button("Move Ronin up")).toBeDisabled();
  expect(button("Move Ronin down")).toBeEnabled();
  expect(button("Move Heat down")).toBeDisabled();
});

it("an unranked list offers no moves, and the switch ranks it", async () => {
  mockLists.lists = [listOf([3, 2, 1], false)];
  // A sort picked before ranking doesn't hide the new ranking.
  sessionStorage.setItem("listdetail_5_sort", "title-asc");
  mockLists.setRanked.mockImplementation(async () => { mockLists.lists = [listOf([3, 2, 1], true)]; });
  open();
  expect(cards()).toEqual(["Alien", "Heat", "Ronin"]);
  expect(screen.queryByRole("button", { name: /Move Alien/ })).toBeNull();
  fireEvent.click(screen.getByRole("switch", { name: "Ranked" }));
  await waitFor(() => expect(cards()).toEqual(["Ronin", "Heat", "Alien"]));
  expect(mockLists.setRanked).toHaveBeenCalledWith(5, true);
  expect(button("Move Heat up")).toBeEnabled();
});

it("switching off goes back to newest first", async () => {
  mockLists.setRanked.mockImplementation(async () => { mockLists.lists = [listOf([3, 2, 1], false)]; });
  open();
  fireEvent.click(screen.getByRole("switch", { name: "Ranked" }));
  await waitFor(() => expect(cards()).toEqual(["Ronin", "Heat", "Alien"]));
  expect(screen.queryByText("Rank")).toBeNull();
});

it("a failed switch is reported", async () => {
  mockLists.setRanked.mockRejectedValue(new Error("x"));
  open();
  fireEvent.click(screen.getByRole("switch", { name: "Ranked" }));
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalled());
});

it("another sort or a filter hides the move buttons and says why", () => {
  open();
  const why = "To move titles, sort by rank and clear the filters.";
  expect(screen.queryByText(why)).toBeNull();
  fireEvent.change(screen.getByPlaceholderText("Search title…"), { target: { value: "ali" } });
  expect(cards()).toEqual(["Alien"]);
  expect(screen.queryByRole("button", { name: /Move Alien/ })).toBeNull();
  expect(screen.getByText(why)).toBeInTheDocument();
});

it("a move sends the new rank, announces it and keeps the focus on the title", async () => {
  mockLists.moveInList.mockImplementation(async () => { mockLists.lists = [listOf([1, 3, 2], true)]; });
  open();
  button("Move Alien up").focus();
  fireEvent.click(button("Move Alien up"));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Alien moved to position 1"));
  expect(mockLists.moveInList).toHaveBeenCalledWith(5, 1, "movie", 1);
  expect(cards()).toEqual(["Alien", "Ronin", "Heat"]);
  // First now, so its Move up is off: the focus goes to Move down.
  expect(button("Move Alien down")).toHaveFocus();
});

it("a failed move is reported and changes nothing", async () => {
  mockLists.moveInList.mockRejectedValue(new Error("x"));
  open();
  fireEvent.click(button("Move Alien up"));
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalled());
  expect(cards()).toEqual(["Ronin", "Alien", "Heat"]);
  expect(screen.getByRole("status")).toHaveTextContent("");
});

describe("Move to position", () => {
  it("moves to the typed position, kept within the list", async () => {
    open();
    fireEvent.click(button("Move Alien to position…"));
    const dialog = await screen.findByRole("dialog");
    const field = within(dialog).getByRole("spinbutton");
    expect(field).toHaveValue("2");
    fireEvent.change(field, { target: { value: "99" } });
    fireEvent.keyDown(field, { key: "Enter", code: "Enter", keyCode: 13, which: 13 });
    await waitFor(() => expect(mockLists.moveInList).toHaveBeenCalledWith(5, 1, "movie", 3));
    await waitFor(() => expect(screen.queryByRole("spinbutton")).toBeNull());
  });

  it("can't be closed while saving, and stays open when the move fails", async () => {
    let fail: (e: Error) => void = () => undefined;
    mockLists.moveInList.mockImplementation(() => new Promise((_, reject) => { fail = reject; }));
    open();
    fireEvent.click(button("Move Alien to position…"));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton"), { target: { value: "1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Move" }));
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled());
    expect(within(dialog).queryByRole("button", { name: "Close" })).toBeNull();
    await act(async () => { fail(new Error("x")); });
    expect(mockToast.showError).toHaveBeenCalled();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeEnabled();
  });
});

it("a list ranked in another tab switches to the rank order", () => {
  mockLists.lists = [listOf([3, 2, 1], false)];
  open();
  mockLists.lists = [listOf([1, 2, 3], true)];
  rerenderPage();
  expect(cards()).toEqual(["Alien", "Heat", "Ronin"]);
});
