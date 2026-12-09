import JSZip from "jszip";
import { buildBackupZip, readBackupZip } from "../backup";
import type { AbandonedEntry } from "../../types";

// did-not-finish: the backup carries the shelf in didnt_finish.csv.

const shelf: AbandonedEntry[] = [
  { id: 550, type: "movie", title: "Fight Club", posterPath: "/fc.jpg", voteAverage: 8.4, abandonedAt: "2024-03-01T10:00:00Z" },
  { id: 1396, type: "tv", title: "Breaking Bad", posterPath: null, voteAverage: 9, abandonedAt: "2024-02-01T10:00:00Z" },
];

const roundTrip = async (zip: JSZip) => readBackupZip(await JSZip.loadAsync(await zip.generateAsync({ type: "uint8array" })));

it("restores every shelf title with its time", async () => {
  const data = await roundTrip(buildBackupZip([], [], [], [], undefined, { followed: [], episodeProgress: [], abandoned: shelf }));
  expect(data.didntFinish.map((r) => [r.mediaId, r.type, r.title, r.posterPath, r.voteAverage, r.abandonedAt])).toEqual([
    [550, "movie", "Fight Club", "/fc.jpg", 8.4, "2024-03-01T10:00:00Z"],
    [1396, "tv", "Breaking Bad", null, 9, "2024-02-01T10:00:00Z"],
  ]);
});

it("reads a backup without the file as an empty shelf", async () => {
  const zip = buildBackupZip([], [], [], []);
  zip.remove("didnt_finish.csv");
  const data = await roundTrip(zip);
  expect(data.didntFinish).toEqual([]);
});
