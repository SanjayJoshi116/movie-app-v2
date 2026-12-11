// request-timeouts: every client has a default time limit, the long calls a
// longer one, and a timed-out request reads as "can't reach the server".
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import userApi, {
  bindSessionUser, bulkImport, bulkRemove, clearLibrary, deleteAccount, publicApi, uploadAvatar,
} from "../userApi";
import { tmdbApi } from "../tmdb";
import { LONG_REQUEST_TIMEOUT_MS, REQUEST_TIMEOUT_MS } from "../../constants/network";
import { CONNECTION_ERROR, getApiError } from "../../utils/apiError";
import { createInflight } from "../../utils/inflight";

afterEach(() => jest.restoreAllMocks());

test("every client fails a request after the default limit", () => {
  expect(userApi.defaults.timeout).toBe(REQUEST_TIMEOUT_MS);
  expect(publicApi.defaults.timeout).toBe(REQUEST_TIMEOUT_MS);
  expect(tmdbApi.defaults.timeout).toBe(REQUEST_TIMEOUT_MS);
  expect(LONG_REQUEST_TIMEOUT_MS).toBeGreaterThan(REQUEST_TIMEOUT_MS);
});

describe("long calls pass the long limit", () => {
  const long = { timeout: LONG_REQUEST_TIMEOUT_MS };

  test("bulk import chunks", async () => {
    const post = jest.spyOn(userApi, "post").mockResolvedValue({ data: { added: 1, skipped: 0, ignored: 0, overLimit: 0 } });
    await bulkImport("watched", [{ mediaId: 1, title: "T" }]);
    expect(post).toHaveBeenCalledWith("/watched/bulk/", expect.anything(), expect.objectContaining(long));
  });

  test("bulk remove chunks", async () => {
    const post = jest.spyOn(userApi, "post").mockResolvedValue({ data: { removed: 1 } });
    await bulkRemove("watchlist", [{ mediaId: 1, mediaType: "movie" }], () => undefined);
    expect(post).toHaveBeenCalledWith("/watchlist/bulk-remove/", expect.anything(), expect.objectContaining(long));
  });

  test("avatar upload, library clear and account deletion", async () => {
    const post = jest.spyOn(userApi, "post").mockResolvedValue({ data: {} });
    const del = jest.spyOn(userApi, "delete").mockResolvedValue({ data: {} });
    await uploadAvatar(new File(["x"], "a.png", { type: "image/png" }));
    await clearLibrary("pw");
    await deleteAccount("pw");
    expect(post).toHaveBeenCalledWith("/auth/avatar/", expect.anything(), expect.objectContaining(long));
    expect(post).toHaveBeenCalledWith("/auth/clear-library/", { password: "pw" }, expect.objectContaining(long));
    expect(del).toHaveBeenCalledWith("/auth/delete-account/", { data: { password: "pw" }, ...long });
  });
});

describe("a request that times out", () => {
  const realAdapter = userApi.defaults.adapter;
  afterEach(() => {
    userApi.defaults.adapter = realAdapter;
    bindSessionUser(null);
    localStorage.clear();
  });

  function timeOut(config: InternalAxiosRequestConfig): Promise<never> {
    return Promise.reject(new AxiosError(`timeout of ${config.timeout}ms exceeded`, "ECONNABORTED", config));
  }

  test("is shown as a connection error, with no retry", async () => {
    const adapter = jest.fn(timeOut);
    userApi.defaults.adapter = adapter;
    const err = await userApi.get("/watched/").catch((e: unknown) => e);
    expect(getApiError(err, "fallback")).toBe(CONNECTION_ERROR);
    expect(adapter).toHaveBeenCalledTimes(1);
  });

  test("frees its in-flight slot, so a repeat starts a new request", async () => {
    userApi.defaults.adapter = jest.fn(timeOut);
    const inflight = createInflight();
    const send = jest.fn(() => userApi.post("/watched/", {}));
    await expect(inflight.run("movie-1", send, "add")).rejects.toBeInstanceOf(AxiosError);
    await expect(inflight.run("movie-1", send, "add")).rejects.toBeInstanceOf(AxiosError);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
