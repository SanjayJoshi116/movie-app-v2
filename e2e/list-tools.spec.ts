import type { Page } from "@playwright/test";
import { test, expect, mockAuthedBase, movieDetail, paginated } from "./fixtures";
import type { BulkImportEntry } from "../src/api/userApi";
import type { BulkImportResponseDTO, UserListDTO, UserListItemDTO, WatchedEntryDTO } from "../src/types/domain";

// list-tools: Duplicate, Save as list and Save collection as list go through
// one create and the bulk list endpoint.

test.beforeEach(async ({ page }) => {
  await mockAuthedBase(page);
});

const item = (id: number, title: string, addedAt: string): UserListItemDTO => ({
  id, mediaId: id, mediaType: "movie", title, posterPath: null, voteAverage: 7, addedAt, note: "", position: null,
});

/** A server for lists: GET answers what exists, POST creates, bulk adds. Returns each bulk body. */
async function mockListsServer(page: Page, initial: UserListDTO[]) {
  const lists = structuredClone(initial);
  const bulks: { listId: number; entries: BulkImportEntry[] }[] = [];
  await page.route("**/api/lists/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const bulk = url.pathname.match(/\/api\/lists\/(\d+)\/items\/bulk\/$/);
    if (req.method() === "POST" && bulk) {
      const listId = Number(bulk[1]);
      const { entries } = req.postDataJSON() as { entries: BulkImportEntry[] };
      bulks.push({ listId, entries });
      const list = lists.find((l) => l.id === listId)!;
      // Undated entries all get "now": the last one created shows first.
      for (const e of entries) {
        list.items.unshift(item(e.mediaId, e.title, e.addedAt ?? new Date().toISOString()));
      }
      return route.fulfill({
        json: { added: entries.length, skipped: 0, ignored: 0, overLimit: 0 } satisfies BulkImportResponseDTO,
      });
    }
    if (req.method() === "POST" && url.pathname.endsWith("/api/lists/")) {
      const { name, description } = req.postDataJSON() as { name: string; description: string };
      const created: UserListDTO = { id: 90 + lists.length, name, description, createdAt: new Date().toISOString(), items: [], ranked: false };
      lists.unshift(created);
      return route.fulfill({ status: 201, json: created });
    }
    return route.fulfill({ json: paginated(lists) });
  });
  return bulks;
}

test("Duplicate copies a list's titles in order and opens the copy", async ({ page }) => {
  const bulks = await mockListsServer(page, [{
    id: 1, name: "Noir", description: "Dark", ranked: false, createdAt: "2024-01-01T10:00:00Z",
    items: [item(12, "Heat", "2024-01-03T10:00:00Z"), item(11, "Alien", "2024-01-02T10:00:00Z")],
  }]);
  await page.goto("/lists/1");
  await page.getByRole("button", { name: "Duplicate" }).click();
  await expect(page.locator("#save-list-name")).toHaveValue("Noir (copy)");
  await page.getByRole("button", { name: /save list/i }).click();

  await expect(page).toHaveURL(/\/lists\/91$/);
  await expect(page.getByRole("heading", { name: "Noir (copy)" })).toBeVisible();
  expect(bulks).toHaveLength(1);
  expect(bulks[0]!.entries.map((e) => [e.mediaId, e.addedAt])).toEqual([
    [12, "2024-01-03T10:00:00Z"], [11, "2024-01-02T10:00:00Z"],
  ]);
  const titles = page.locator(".ant-card-meta-title");
  await expect(titles).toHaveText(["Heat", "Alien"]);
});

test("a ranked list is made and reordered by keyboard", async ({ page }) => {
  const list: UserListDTO = {
    id: 1, name: "Noir", description: "", ranked: false, createdAt: "2024-01-01T10:00:00Z",
    items: [
      item(13, "Ronin", "2024-01-04T10:00:00Z"), item(12, "Heat", "2024-01-03T10:00:00Z"),
      item(11, "Alien", "2024-01-02T10:00:00Z"),
    ],
  };
  const number = () => { list.items = list.items.map((i, index) => ({ ...i, position: index + 1 })); };
  await page.route("**/api/lists/**", (route) => {
    const req = route.request();
    const move = new URL(req.url()).pathname.match(/\/items\/(\d+)\/move\/$/);
    if (move) {
      const at = list.items.findIndex((i) => i.id === Number(move[1]));
      const [moved] = list.items.splice(at, 1);
      list.items.splice((req.postDataJSON() as { position: number }).position - 1, 0, moved!);
      number();
      return route.fulfill({ json: list });
    }
    if (req.method() === "PATCH") {
      list.ranked = (req.postDataJSON() as { ranked: boolean }).ranked;
      number();
      return route.fulfill({ json: list });
    }
    return route.fulfill({ json: paginated([list]) });
  });
  await page.goto("/lists/1");
  const titles = page.locator(".ant-card-meta-title");
  await expect(titles).toHaveText(["Ronin", "Heat", "Alien"]);
  await page.getByRole("switch", { name: "Ranked" }).focus();
  await page.keyboard.press("Space");

  const up = page.getByRole("button", { name: "Move Alien up" });
  await up.focus();
  await page.keyboard.press("Enter");
  await expect(titles).toHaveText(["Ronin", "Alien", "Heat"]);
  // The focus followed the title, so the same key goes on moving it.
  await expect(up).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(titles).toHaveText(["Alien", "Ronin", "Heat"]);
  await expect(up).toBeDisabled();
  await expect(page.getByRole("button", { name: "Move Alien down" })).toBeFocused();
});

test("Save as list keeps the Watched page's filter and order", async ({ page }) => {
  const bulks = await mockListsServer(page, []);
  const entry = (id: number, title: string, mediaType: "movie" | "tv", day: number): WatchedEntryDTO => ({
    id, mediaId: 4000 + id, mediaType, title, posterPath: null, voteAverage: 7,
    watchedAt: `2024-01-0${day}T10:00:00Z`, watchedTz: "", originalLanguage: "en", releaseYear: 2000,
    runtimeMinutes: null, platform: null,
  });
  const entries = [entry(1, "Heat", "movie", 3), entry(2, "Severance", "tv", 2), entry(3, "Alien", "movie", 1)];
  await page.route("**/api/watched/**", (route) => route.fulfill({ json: paginated(entries) }));
  await page.goto("/watched");
  await page.locator(".ant-select", { hasText: /^(All Types|Movies|TV Shows)$/ }).click();
  await page.locator(".ant-select-item-option", { hasText: "Movies" }).click();
  await expect(page.getByText("Severance")).toHaveCount(0);

  await page.getByRole("button", { name: "Save as list" }).click();
  await expect(page.getByText("2 titles will be saved")).toBeVisible();
  await page.locator("#save-list-name").fill("Watched movies");
  await page.getByRole("button", { name: /save list/i }).click();

  await expect(page.getByText("\"Watched movies\": 2 added.")).toBeVisible();
  // Undated, so sent in reverse: the list then shows Heat, Alien like the page.
  expect(bulks[0]!.entries.map((e) => e.title)).toEqual(["Alien", "Heat"]);
});

test("Save collection as list saves the series oldest first", async ({ page }) => {
  const bulks = await mockListsServer(page, []);
  await page.route("**/api/tmdb/movie/100**", (route) => route.fulfill({
    json: movieDetail({ belongs_to_collection: { id: 50, name: "Trilogy", poster_path: null, backdrop_path: null } }),
  }));
  await page.route("**/api/tmdb/collection/50**", (route) => route.fulfill({
    json: { id: 50, name: "Trilogy Collection", parts: [
      { id: 102, title: "Part Two", release_date: "2004-01-01", poster_path: null, vote_average: 7 },
      { id: 103, title: "Part Three", release_date: "", poster_path: null, vote_average: 0 },
      { id: 100, title: "Movie 1", release_date: "2001-01-01", poster_path: null, vote_average: 8 },
    ] },
  }));
  await page.goto("/movie/100");
  // collection-pages: the movie page links to the collection, which saves it.
  await page.getByRole("link", { name: "Part of Trilogy" }).click();
  await expect(page).toHaveURL("/collection/50");
  await page.getByRole("button", { name: "Save collection as list" }).click();
  await expect(page.locator("#save-list-name")).toHaveValue("Trilogy Collection");
  await page.getByRole("button", { name: /save list/i }).click();

  await expect(page.getByText("\"Trilogy Collection\": 3 added.")).toBeVisible();
  expect(bulks[0]!.entries.map((e) => e.mediaId)).toEqual([103, 102, 100]);
});

test("a collection that fails to load creates no list", async ({ page }) => {
  const bulks = await mockListsServer(page, []);
  let created = false;
  page.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/api/lists/")) created = true; });
  await page.route("**/api/tmdb/movie/100**", (route) => route.fulfill({
    json: movieDetail({ belongs_to_collection: { id: 50, name: "Trilogy", poster_path: null, backdrop_path: null } }),
  }));
  await page.route("**/api/tmdb/collection/50**", (route) => route.fulfill({ status: 500, json: {} }));
  await page.goto("/collection/50");
  await expect(page.getByText("Couldn't load collection")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save collection as list" })).toHaveCount(0);
  expect(created).toBe(false);
  expect(bulks).toHaveLength(0);
});
