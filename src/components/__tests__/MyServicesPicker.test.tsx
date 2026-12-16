import type { ContextType } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MyServicesPicker } from "../MyServicesPicker";
import { fetchProviderList } from "../../api/tmdb";
import { resetRegionProvidersForTests } from "../../hooks/useRegionProviders";
import { UIContext } from "../../context/UIContext";

// my-services: Edit Profile's picker.

jest.setTimeout(20_000);

jest.mock("../../api/tmdb", () => ({ __esModule: true, fetchProviderList: jest.fn() }));
const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showUndo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));
const mockMine = {
  services: [] as { providerId: number; name: string; logoPath: string | null }[],
  loading: false, error: null as unknown,
  retry: jest.fn(), add: jest.fn(), remove: jest.fn(),
};
jest.mock("../../hooks/useMyServices", () => ({ useMyServices: () => mockMine }));

const entry = (id: number, name: string) => ({
  provider_id: id, provider_name: name, logo_path: null, display_priority: id, display_priorities: {},
});
const list = fetchProviderList as jest.Mock;

// antd's Form.Item reads breakpoints through matchMedia, which jsdom lacks.
beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  resetRegionProvidersForTests();
  mockMine.services = [];
  mockMine.error = null;
  mockMine.add.mockResolvedValue(undefined);
  mockMine.remove.mockResolvedValue(undefined);
  list.mockImplementation((type: string) => Promise.resolve({ data: { results:
    type === "movie" ? [entry(2, "Apple TV Store"), entry(8, "Netflix"), entry(350, "Apple TV")] : [entry(8, "Netflix"), entry(15, "Hulu")] } }));
});

const picker = (region: string) => (
  <UIContext.Provider value={{ region } as unknown as ContextType<typeof UIContext>}>
    <MyServicesPicker />
  </UIContext.Provider>
);
const box = () => screen.getByRole("combobox", { name: "My services" });
async function openPicker(region = "US") {
  const view = render(picker(region));
  await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  await act(async () => { await Promise.resolve(); });
  fireEvent.mouseDown(box());
  return view;
}

it("offers movie and TV services once each, without the stores", async () => {
  await openPicker();
  await screen.findByTitle("Netflix");
  const titles = screen.getAllByTitle(/^(Netflix|Hulu|Apple TV.*)$/).map((o) => o.getAttribute("title"));
  expect(titles).toEqual(["Netflix", "Hulu", "Apple TV"]);
});

it("saves a pick and says so", async () => {
  await openPicker();
  fireEvent.click(await screen.findByTitle("Netflix"));
  await waitFor(() => expect(mockToast.showSuccess).toHaveBeenCalledWith("Added Netflix to your services"));
  expect(mockMine.add).toHaveBeenCalledWith({ providerId: 8, name: "Netflix", logoPath: null });
});

it("a failed save shows an error and no tag", async () => {
  mockMine.add.mockRejectedValue(new Error("down"));
  await openPicker();
  fireEvent.click(await screen.findByTitle("Netflix"));
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalledWith("Failed to add Netflix."));
  expect(screen.getAllByTitle("Netflix")).toHaveLength(1); // the option, no tag
});

it("keeps a saved service the region doesn't have, marked", async () => {
  mockMine.services = [{ providerId: 421, name: "Joyn Plus", logoPath: null }];
  render(picker("GB"));
  expect(await screen.findByText("Joyn Plus (not offered in United Kingdom)")).toBeInTheDocument();
});

it("says when the choices can't be loaded, with the saved ones still removable", async () => {
  mockMine.services = [{ providerId: 8, name: "Netflix", logoPath: null }];
  list.mockRejectedValue(new Error("down"));
  render(picker("US"));
  expect(await screen.findByText(/Couldn't load the services for United States/)).toBeInTheDocument();
  expect(screen.getByText("Netflix")).toBeInTheDocument();
  fireEvent.keyDown(box(), { key: "Backspace", code: "Backspace", keyCode: 8, which: 8 });
  await waitFor(() => expect(mockMine.remove).toHaveBeenCalledWith(8));
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(list).toHaveBeenCalledTimes(4));
});

it("can't be changed while the saved list is unknown", async () => {
  mockMine.error = new Error("down");
  render(picker("US"));
  expect(await screen.findByText(/Couldn't load your services/)).toBeInTheDocument();
  expect(box()).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(mockMine.retry).toHaveBeenCalled();
});
