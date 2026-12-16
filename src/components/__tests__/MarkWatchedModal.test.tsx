import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MarkWatchedModal } from "../MarkWatchedModal";
import { fetchMovieDetails, fetchProviderList } from "../../api/tmdb";
import type { ContextType } from "react";
import { resetRegionProvidersForTests } from "../../hooks/useRegionProviders";
import { UIContext } from "../../context/UIContext";

jest.setTimeout(20_000);

// mark-watched spec: the dialog holds while saving and survives a failed save.
jest.mock("../../api/tmdb", () => ({ __esModule: true, fetchMovieDetails: jest.fn(), fetchTVDetails: jest.fn(), fetchProviderList: jest.fn() }));
// my-services: none saved unless a test says so.
let mockServices: { services: { providerId: number; name: string; logoPath: null }[] };
jest.mock("../../hooks/useMyServices", () => ({ useMyServices: () => mockServices }));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  resetRegionProvidersForTests();
  mockServices = { services: [] };
  (fetchMovieDetails as jest.Mock).mockResolvedValue({ data: { runtime: 139, release_date: "1999-10-15", original_language: "en" } });
});

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

async function openDialog(onConfirm: jest.Mock, onCancel = jest.fn()) {
  render(<MarkWatchedModal open mediaId={550} mediaType="movie" onCancel={onCancel} onConfirm={onConfirm} />);
  const runtime = await screen.findByLabelText("Runtime (minutes)");
  await waitFor(() => expect(runtime).toHaveValue("139"));
  return { runtime, onCancel };
}

const okButton = () => screen.getByRole("button", { name: /Mark Watched/ });

it("can't be closed and doesn't save twice while saving", async () => {
  const save = deferred();
  const onConfirm = jest.fn(() => save.promise);
  const { onCancel } = await openDialog(onConfirm);

  fireEvent.click(okButton());
  await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
  fireEvent.click(okButton());
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(onCancel).not.toHaveBeenCalled();
  expect(onConfirm).toHaveBeenCalledTimes(1);

  await act(async () => { save.resolve(); await save.promise; });
  expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
});

it("a failed save keeps the dialog open with what was entered", async () => {
  const save = deferred();
  const onConfirm = jest.fn(() => save.promise);
  const { runtime } = await openDialog(onConfirm);
  fireEvent.change(runtime, { target: { value: "150" } });

  fireEvent.click(okButton());
  await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ runtimeMinutes: 150 })));
  await act(async () => { save.reject(new Error("500")); await save.promise.catch(() => {}); });

  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByLabelText("Runtime (minutes)")).toHaveValue("150");
  expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
});

it("a region change keeps the entered runtime and re-picks only the platforms", async () => {
  (fetchMovieDetails as jest.Mock).mockClear().mockResolvedValue({
    data: {
      runtime: 139,
      "watch/providers": { results: {
        US: { flatrate: [{ provider_name: "Netflix" }] },
        IN: { flatrate: [{ provider_name: "Hotstar" }] },
      } },
    },
  });
  const dialog = (region: string) => (
    <UIContext.Provider value={{ region } as unknown as ContextType<typeof UIContext>}>
      <MarkWatchedModal open mediaId={550} mediaType="movie" onCancel={jest.fn()} onConfirm={jest.fn()} />
    </UIContext.Provider>
  );
  const { rerender } = render(dialog("US"));
  const runtime = await screen.findByLabelText("Runtime (minutes)");
  await waitFor(() => expect(runtime).toHaveValue("139"));
  fireEvent.change(runtime, { target: { value: "95" } });

  rerender(dialog("IN"));
  fireEvent.mouseDown(screen.getByLabelText("Watched on (optional)"));
  expect(await screen.findByTitle("Hotstar")).toBeInTheDocument();
  expect(screen.queryByTitle("Netflix")).toBeNull();
  expect(runtime).toHaveValue("95");
  expect(fetchMovieDetails).toHaveBeenCalledTimes(1);
});

// watch-date-picker: Today sends no date; Yesterday sends noon of the day before.
it("sends no watch time for Today", async () => {
  const onConfirm = jest.fn(() => Promise.resolve());
  await openDialog(onConfirm);
  fireEvent.click(okButton());
  await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
  expect(onConfirm.mock.calls[0]).toEqual([expect.not.objectContaining({ watchedAt: expect.anything() })]);
});

it("sends noon of yesterday, in the device's zone, for Yesterday", async () => {
  const onConfirm = jest.fn(() => Promise.resolve());
  await openDialog(onConfirm);
  fireEvent.click(screen.getByText("Yesterday"));
  fireEvent.click(okButton());
  await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
  const { watchedAt } = (onConfirm.mock.calls[0] as unknown as [{ watchedAt: string }])[0];
  const sent = new Date(watchedAt);
  const now = new Date();
  const expected = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
  expect(sent.getTime()).toBe(expected.getTime());
});

it("asks for a day when Pick a date has none", async () => {
  const onConfirm = jest.fn(() => Promise.resolve());
  await openDialog(onConfirm);
  fireEvent.click(screen.getByText("Pick a date"));
  expect(await screen.findByLabelText("Day")).toBeInTheDocument();
  fireEvent.click(okButton());
  expect(await screen.findByText("Pick the day you watched it.")).toBeInTheDocument();
  expect(onConfirm).not.toHaveBeenCalled();
});

// my-services: the user's services first, whether or not they have the title.
describe("platform order", () => {
  const provider = (id: number, name: string) => ({ provider_id: id, provider_name: name, logo_path: "/x.png" });

  async function platforms() {
    await openDialog(jest.fn());
    fireEvent.mouseDown(screen.getByLabelText("Watched on (optional)"));
    await screen.findByTitle(/^Other/);
    return () => screen.getAllByTitle(/^(Netflix|MUBI|Hulu|Joyn Plus|Other.*)$/).map((o) => o.getAttribute("title"));
  }

  beforeEach(() => {
    (fetchMovieDetails as jest.Mock).mockResolvedValue({ data: {
      runtime: 139,
      "watch/providers": { results: { US: { flatrate: [provider(15, "Hulu"), provider(8, "Netflix")] } } },
    } });
    (fetchProviderList as jest.Mock).mockResolvedValue({ data: { results: [provider(8, "Netflix"), provider(11, "MUBI")] } });
  });

  it("lists services with the title, then the user's others the region has, then the rest", async () => {
    mockServices.services = [
      { providerId: 11, name: "MUBI", logoPath: null },
      { providerId: 8, name: "Netflix", logoPath: null },
      { providerId: 421, name: "Joyn Plus", logoPath: null }, // not in the US
    ];
    const titles = await platforms();
    await waitFor(() => expect(titles()).toEqual(["Netflix", "MUBI", "Hulu", expect.stringMatching(/^Other/)]));
    // Each name once: a picked one would also show in the closed select.
  });

  it("is the title's own providers when none are saved, with no extra request", async () => {
    const titles = await platforms();
    await waitFor(() => expect(titles()).toEqual(["Hulu", "Netflix", expect.stringMatching(/^Other/)]));
    expect(fetchProviderList).not.toHaveBeenCalled();
  });
});
