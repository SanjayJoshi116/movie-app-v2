import type { UpNextItem } from "../../api/userApi";
import { localISODate } from "../formatDate";
import { upNextNote, upNextStatusText } from "../upNext";

const item = (over: Partial<UpNextItem> = {}): UpNextItem => ({
  id: 1, title: "Show", posterPath: null, season: 2, episode: 5, updatedAt: "2026-12-01T00:00:00Z",
  status: "behind", behind: 4, next: null, ended: false, ...over,
});

it.each<[string, Partial<UpNextItem>, string, string]>([
  ["behind", {}, "4 more episodes aired", "4 more aired"],
  ["behind by one", { behind: 1 }, "1 more episode aired", "1 more aired"],
  ["behind, not countable", { behind: null }, "more episodes aired", "more aired"],
  ["stalled", { status: "stalled" }, "4 more episodes aired", "4 more aired"],
  ["next dated", { status: "caught_up", behind: 0, next: { season: 3, episode: 3, date: "2099-01-14" } }, "S3 E3 on 14-01-2099", "S3 E3 on 14-01-2099"],
  ["next today", { status: "caught_up", behind: 0, next: { season: 3, episode: 3, date: localISODate(new Date()) } }, "S3 E3 airs today", "S3 E3 airs today"],
  ["ended", { status: "caught_up", behind: 0, ended: true }, "show has ended", "show has ended"],
  ["nothing dated", { status: "caught_up", behind: 0 }, "no new episode dated", "no new episode dated"],
  ["not known", { status: "unknown", behind: null }, "", ""],
  ["not known, next dated", { status: "unknown", behind: null, next: { season: 3, episode: 1, date: "2099-01-14" } }, "S3 E1 on 14-01-2099", "S3 E1 on 14-01-2099"],
  ["not known, ended", { status: "unknown", behind: null, ended: true }, "show has ended", "show has ended"],
  ["not checked", { status: "unchecked", behind: null }, "", ""],
])("words the status: %s", (_name, over, text, short) => {
  expect(upNextStatusText(item(over))).toBe(text);
  expect(upNextStatusText(item(over), { short: true })).toBe(short);
});

it("puts the tracked episode first, alone when the status isn't known", () => {
  expect(upNextNote(item())).toBe("S2 E5, 4 more episodes aired");
  expect(upNextNote(item({ status: "unknown", behind: null }))).toBe("S2 E5");
});
