// cross-tab-library-sync: userApi announces a successful library write, with
// the tab's account, and nothing for reads, failures or a signed-out tab.
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import userApi, { bindSessionUser } from "../userApi";
import { announce } from "../../utils/crossTabSync";

jest.mock("../../utils/crossTabSync", () => ({
  ...jest.requireActual("../../utils/crossTabSync"),
  announce: jest.fn(),
}));

const mockAnnounce = announce as jest.Mock;
const realAdapter = userApi.defaults.adapter;
let status = 200;

function adapter(config: InternalAxiosRequestConfig): Promise<AxiosResponse> {
  const response = { data: {}, status, statusText: String(status), headers: {}, config } as AxiosResponse;
  if (status >= 400) return Promise.reject(new AxiosError(`HTTP ${status}`, undefined, config, null, response));
  return Promise.resolve(response);
}

beforeEach(() => {
  status = 200;
  mockAnnounce.mockClear();
  localStorage.setItem("cinedb_user", JSON.stringify({ id: 5 }));
  localStorage.setItem("cinedb_access", "a");
  bindSessionUser(5);
  userApi.defaults.adapter = adapter;
});

afterEach(() => {
  userApi.defaults.adapter = realAdapter;
  bindSessionUser(null);
  localStorage.clear();
});

test("a successful write announces its collections for the bound account", async () => {
  await userApi.post("/watched/", {});
  expect(mockAnnounce).toHaveBeenCalledWith(["watched", "abandoned"], 5, expect.any(Function));
  const isCurrent = mockAnnounce.mock.calls[0][2] as () => boolean;
  expect(isCurrent()).toBe(true);
  bindSessionUser(null); // signed out before the batch went out
  expect(isCurrent()).toBe(false);
});

test("reads, the snapshot refresh and failed writes announce nothing", async () => {
  await userApi.get("/watched/");
  await userApi.post("/library/snapshot/", {});
  status = 400;
  await userApi.post("/ratings/", {}).catch(() => undefined);
  expect(mockAnnounce).not.toHaveBeenCalled();
});

test("a tab with no bound account announces nothing", async () => {
  bindSessionUser(null);
  localStorage.removeItem("cinedb_user");
  await userApi.post("/watchlist/", {});
  expect(mockAnnounce).not.toHaveBeenCalled();
});

test("writes that change what the bell lists tell this tab, and no others do", async () => {
  const told = jest.fn();
  window.addEventListener("cinedb:news-changed", told);
  try {
    await userApi.post("/episode-progress/1396/", {});
    await userApi.delete("/watchlist/movie/5/");
    await userApi.post("/watched/bulk-remove/", {});
    expect(told).toHaveBeenCalledTimes(3);

    await userApi.get("/watched/");
    await userApi.patch("/watchlist/movie/5/", { note: "x" });
    await userApi.post("/ratings/", {});
    await userApi.post("/notifications/mark-seen/", {});
    await userApi.post("/library/snapshot/", {});
    status = 400;
    await userApi.post("/watched/", {}).catch(() => undefined);
    expect(told).toHaveBeenCalledTimes(3);
  } finally {
    window.removeEventListener("cinedb:news-changed", told);
  }
});
