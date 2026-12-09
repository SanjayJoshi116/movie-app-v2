import { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { tmdbApi } from "../tmdb";
import { getTmdbStatus, markTmdbLive, markTmdbSaved } from "../../utils/tmdbStatus";

type Answer = { status: number; headers?: Record<string, string>; data?: unknown } | "network";
let answer: Answer;
const realAdapter = tmdbApi.defaults.adapter;

function adapter(config: InternalAxiosRequestConfig): Promise<AxiosResponse> {
  if (answer === "network") return Promise.reject(new AxiosError("Network Error", "ERR_NETWORK", config));
  const { status, headers = {}, data = { id: 550 } } = answer;
  const response = { data, status, statusText: String(status), headers, config } as AxiosResponse;
  if (status >= 400) return Promise.reject(new AxiosError(`HTTP ${status}`, undefined, config, null, response));
  return Promise.resolve(response);
}

beforeEach(() => {
  localStorage.clear();
  tmdbApi.defaults.adapter = adapter;
  markTmdbLive();
});

afterAll(() => {
  tmdbApi.defaults.adapter = realAdapter;
  markTmdbLive();
});

const get = () => tmdbApi.get("/movie/550").catch(() => undefined);

test.each(["STALE", "stale"])("an X-Cache: %s answer marks the data saved", async (value) => {
  answer = { status: 200, headers: { "x-cache": value } };
  await get();
  expect(getTmdbStatus()).toBe("saved");
});

test.each(["MISS", "BYPASS", "miss"])("an X-Cache: %s answer (TMDB just answered) marks it live", async (value) => {
  markTmdbSaved();
  answer = { status: 200, headers: { "x-cache": value } };
  await get();
  expect(getTmdbStatus()).toBe("live");
});

test.each(["HIT", undefined])("an X-Cache: %s answer says nothing about TMDB now", async (value) => {
  markTmdbSaved();
  answer = { status: 200, headers: value ? { "x-cache": value } : {} };
  await get();
  expect(getTmdbStatus()).toBe("saved");
});

test("a 503 tmdb_unavailable marks TMDB unreachable and still rejects", async () => {
  answer = { status: 503, data: { error: "TMDB can't be reached right now.", code: "tmdb_unavailable" } };
  await expect(tmdbApi.get("/movie/551")).rejects.toBeInstanceOf(AxiosError);
  expect(getTmdbStatus()).toBe("unreachable");
});

test.each([
  ["a plain 502", { status: 502, data: { error: "TMDB request failed." } } as Answer],
  ["a 503 without the code", { status: 503, data: {} } as Answer],
  ["a network error", "network" as Answer],
])("%s leaves the status as it was", async (_name, a) => {
  answer = a;
  await get();
  expect(getTmdbStatus()).toBe("live");
  markTmdbSaved();
  await get();
  expect(getTmdbStatus()).toBe("saved");
});
