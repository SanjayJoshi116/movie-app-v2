import fs from "fs";
import path from "path";
import { matchPath } from "react-router-dom";

// installable-app: the web app manifest. Its icons must exist at the sizes it
// declares, and its shortcut and share addresses must be pages the app has.

const ROOT = path.resolve(__dirname, "../../..");
const PUBLIC = path.join(ROOT, "public");
const manifest = JSON.parse(fs.readFileSync(path.join(PUBLIC, "manifest.json"), "utf8")) as {
  id: string; start_url: string; scope: string; display: string; name: string;
  icons: { src: string; sizes: string; type: string; purpose?: string }[];
  shortcuts: { name: string; url: string; icons?: { src: string; sizes: string }[] }[];
  share_target: { action: string; method: string; params: Record<string, string> };
};
// The app's routes, read from App.tsx rather than restated here.
const ROUTES = [...fs.readFileSync(path.join(ROOT, "src/App.tsx"), "utf8").matchAll(/<Route\s+path="([^"*]+)"/g)].map((m) => m[1]!);

/** Width and height from a PNG's IHDR chunk. */
function pngSize(file: string): string {
  const buf = fs.readFileSync(file);
  expect(buf.subarray(1, 4).toString("ascii")).toBe("PNG");
  return `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`;
}

const isRoute = (url: string) => ROUTES.some((route) => matchPath(route, new URL(url, "https://app.test").pathname));

it("keeps the identity installed apps already have, and its scope", () => {
  // Browsers derived the id from the old start_url ".", which is "/".
  expect(manifest).toMatchObject({ id: "/", start_url: "/", scope: "/", display: "standalone", name: "CINE DB" });
});

it("has every PNG icon at its declared size, maskable ones included", () => {
  const pngs = manifest.icons.filter((icon) => icon.type === "image/png");
  for (const icon of [...pngs, ...manifest.shortcuts.flatMap((s) => s.icons ?? [])]) {
    expect(pngSize(path.join(PUBLIC, icon.src))).toBe(icon.sizes);
  }
  expect(manifest.icons.filter((icon) => icon.purpose === "maskable").map((icon) => icon.sizes).sort()).toEqual(["192x192", "512x512"]);
  expect(fs.existsSync(path.join(PUBLIC, "favicon.ico"))).toBe(true);
});

it("offers Search, Watchlist and Rate as shortcuts to real pages", () => {
  expect(manifest.shortcuts.map((s) => s.name)).toEqual(["Search", "Watchlist", "Rate"]);
  for (const { url } of manifest.shortcuts) expect(isRoute(url)).toBe(true);
});

it("shares into the search as a GET, text as q and a bare link as url", () => {
  expect(manifest.share_target).toEqual({ action: "/search", method: "GET", params: { text: "q", url: "url" } });
  expect(isRoute(manifest.share_target.action)).toBe(true);
  expect(isRoute("/nowhere")).toBe(false);
});
