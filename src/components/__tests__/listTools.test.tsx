import type { ComponentProps } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { bulkAddListItems, emptyBulkResult, sessionGuard, SessionEndedError } from "../../api/userApi";
import { SaveAsListDialog } from "../lists/SaveAsListDialog";
import { MergeListDialog } from "../lists/MergeListDialog";
import type { UserList, WatchlistEntry } from "../../types";

// list-tools: each tool's run, through the shared dialogs.

jest.setTimeout(30_000);
const SLOW = { timeout: 10_000 };

const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));

const mockLists = {
  lists: [] as UserList[],
  createList: jest.fn(),
  reloadLists: jest.fn(),
  deleteList: jest.fn(),
};
jest.mock("../../context/useListsContext", () => ({ useListsContext: () => mockLists }));

let sessionCurrent = true;
jest.mock("../../api/userApi", () => {
  const actual = jest.requireActual("../../api/userApi");
  return { ...actual, bulkAddListItems: jest.fn(), sessionGuard: jest.fn() };
});
const mockBulk = bulkAddListItems as jest.Mock;

const item = (n: number): WatchlistEntry => ({
  id: n, type: "movie", title: `T${n}`, posterPath: null, voteAverage: 5, addedAt: `2026-01-${10 + n}T00:00:00Z`,
});
const source: UserList = { id: 1, name: "Source", description: "", createdAt: "x", items: [1, 2, 3].map(item) };
const target: UserList = { id: 2, name: "Target", description: "", createdAt: "x", items: [item(1)] };

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  jest.clearAllMocks();
  sessionCurrent = true;
  (sessionGuard as jest.Mock).mockImplementation(() => ({
    isCurrent: () => sessionCurrent,
    check: () => { if (!sessionCurrent) throw new SessionEndedError(); },
  }));
  mockLists.lists = [source, target];
  mockLists.createList.mockImplementation(async (name: string) => ({ id: 9, name, description: "", createdAt: "x", items: [] }));
  mockLists.reloadLists.mockResolvedValue(undefined);
  mockLists.deleteList.mockResolvedValue(undefined);
  mockBulk.mockResolvedValue({ ...emptyBulkResult(), added: 3 });
});

function renderSave(props: Partial<ComponentProps<typeof SaveAsListDialog>> = {}) {
  const onClose = jest.fn();
  const onSaved = jest.fn();
  render(
    <SaveAsListDialog
      open onClose={onClose} onSaved={onSaved} heading="Duplicate list" defaultName="Source (copy)"
      titles={source.items} {...props}
    />,
  );
  return { onClose, onSaved };
}

const save = () => fireEvent.click(screen.getByRole("button", { name: /save list/i }));

describe("SaveAsListDialog", () => {
  it("creates the list, adds the titles and reports the counts", async () => {
    const { onSaved, onClose } = renderSave({ keepDates: true });
    save();
    await waitFor(() => expect(mockToast.showSuccess).toHaveBeenCalledWith("\"Source (copy)\": 3 added."), SLOW);
    expect(mockLists.createList).toHaveBeenCalledWith("Source (copy)", "", {});
    expect(mockBulk.mock.calls[0][0]).toBe(9);
    expect(mockLists.reloadLists).toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalledWith({ id: 9, name: "Source (copy)" });
    expect(onClose).toHaveBeenCalled();
  });

  it("duplicates a ranked list as a ranked list, in rank order (ranked-lists)", async () => {
    mockLists.createList.mockResolvedValue({ id: 9, name: "Source (copy)", description: "", createdAt: "x", items: [], ranked: true });
    renderSave({ keepDates: true, ranked: true });
    save();
    await waitFor(() => expect(mockBulk).toHaveBeenCalled(), SLOW);
    expect(mockLists.createList).toHaveBeenCalledWith("Source (copy)", "", { ranked: true });
    expect(mockBulk.mock.calls[0][1].map((e: { mediaId: number }) => e.mediaId)).toEqual([1, 2, 3]);
  });

  it("names the limit for titles that didn't fit", async () => {
    mockBulk.mockResolvedValue({ ...emptyBulkResult(), added: 2, overLimit: 1 });
    renderSave();
    save();
    await waitFor(() => expect(mockToast.showError)
      .toHaveBeenCalledWith("\"Source (copy)\": 2 added, 1 didn't fit the 2,000-title limit."), SLOW);
  });

  it("names the kept list when adding fails after the create", async () => {
    mockBulk.mockResolvedValue({ ...emptyBulkResult(), failed: 3 });
    const { onSaved } = renderSave();
    save();
    await waitFor(() => expect(mockToast.showError).toHaveBeenCalledWith(
      expect.stringContaining("\"Source (copy)\" was saved, but 3 titles weren't added")), SLOW);
    expect(onSaved).toHaveBeenCalled(); // the list is kept
  });

  it("shows the create error (the list limit) and adds nothing", async () => {
    mockLists.createList.mockRejectedValue({
      isAxiosError: true, response: { status: 400, data: { detail: "You can have at most 200 lists." } },
    });
    const { onClose } = renderSave();
    save();
    await waitFor(() => expect(mockToast.showError).toHaveBeenCalled(), SLOW);
    expect(mockBulk).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("ends silently when the session ends mid-run", async () => {
    mockBulk.mockImplementation(async () => { sessionCurrent = false; return { ...emptyBulkResult(), added: 3 }; });
    const { onSaved } = renderSave();
    save();
    await waitFor(() => expect(mockBulk).toHaveBeenCalled(), SLOW);
    await new Promise((r) => setTimeout(r, 50));
    expect(mockToast.showSuccess).not.toHaveBeenCalled();
    expect(mockToast.showError).not.toHaveBeenCalled();
    expect(mockLists.reloadLists).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("MergeListDialog", () => {
  async function merge({ deleteSource = false } = {}) {
    const onClose = jest.fn();
    const onSourceDeleted = jest.fn();
    render(<MergeListDialog open onClose={onClose} source={source} onSourceDeleted={onSourceDeleted} />);
    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(await screen.findByText("Target (1 items)"));
    if (deleteSource) fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /merge/i }));
    return { onClose, onSourceDeleted };
  }

  it("never offers the source list as the target", async () => {
    render(<MergeListDialog open onClose={jest.fn()} source={source} onSourceDeleted={jest.fn()} />);
    fireEvent.mouseDown(screen.getByRole("combobox"));
    expect(await screen.findByText("Target (1 items)")).toBeInTheDocument();
    expect(screen.queryByText("Source (3 items)")).not.toBeInTheDocument();
  });

  it("skips titles already there and keeps the source by default", async () => {
    mockBulk.mockResolvedValue({ ...emptyBulkResult(), added: 2, skipped: 1 });
    await merge();
    await waitFor(() => expect(mockToast.showSuccess)
      .toHaveBeenCalledWith("\"Target\": 2 added, 1 already in the list."), SLOW);
    expect(mockBulk.mock.calls[0][0]).toBe(2);
    expect(mockLists.deleteList).not.toHaveBeenCalled();
  });

  it("adds to a ranked list in the source's order, so it ranks them that way (ranked-lists)", async () => {
    mockLists.lists = [source, { ...target, ranked: true }];
    await merge();
    await waitFor(() => expect(mockBulk).toHaveBeenCalled(), SLOW);
    expect(mockBulk.mock.calls[0][1].map((e: { mediaId: number }) => e.mediaId)).toEqual([1, 2, 3]);
  });

  it("deletes the source when asked and every title is in", async () => {
    mockBulk.mockResolvedValue({ ...emptyBulkResult(), added: 2, skipped: 1 });
    const { onSourceDeleted } = await merge({ deleteSource: true });
    await waitFor(() => expect(onSourceDeleted).toHaveBeenCalled(), SLOW);
    expect(mockLists.deleteList).toHaveBeenCalledWith(1);
  });

  it("keeps the source when the target is full", async () => {
    mockBulk.mockResolvedValue({ ...emptyBulkResult(), added: 1, skipped: 1, overLimit: 1 });
    const { onSourceDeleted } = await merge({ deleteSource: true });
    await waitFor(() => expect(mockToast.showError)
      .toHaveBeenCalledWith("\"Target\": 1 added, 1 already in the list, 1 didn't fit the 2,000-title limit."), SLOW);
    expect(mockLists.deleteList).not.toHaveBeenCalled();
    expect(onSourceDeleted).not.toHaveBeenCalled();
    expect(mockToast.showInfo).toHaveBeenCalledWith(expect.stringContaining("\"Source\" was kept"));
  });
});
