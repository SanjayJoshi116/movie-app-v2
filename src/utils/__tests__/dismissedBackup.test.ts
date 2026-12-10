import JSZip from "jszip";
import { buildBackupZip, readBackupZip, type BackupDismissed } from "../backup";

// dismiss-recommendations: the backup carries titles hidden from For You in dismissed.csv.

const dismissed: BackupDismissed[] = [
  { mediaId: 550, mediaType: "movie", title: "Fight Club", dismissedAt: "2024-03-01T10:00:00Z" },
  { mediaId: 1396, mediaType: "tv", title: "Breaking Bad", dismissedAt: "2024-02-01T10:00:00Z" },
  { mediaId: 7, mediaType: "movie", title: "=cmd" },
];

const roundTrip = async (zip: JSZip) => readBackupZip(await JSZip.loadAsync(await zip.generateAsync({ type: "uint8array" })));

it("restores every dismissed title with its time", async () => {
  const data = await roundTrip(buildBackupZip([], [], [], [], undefined, { followed: [], episodeProgress: [], dismissed }));
  expect(data.dismissed).toEqual(dismissed);
});

it("reads a backup without the file as no dismissals", async () => {
  const zip = buildBackupZip([], [], [], []);
  zip.remove("dismissed.csv");
  expect((await roundTrip(zip)).dismissed).toEqual([]);
});

it("drops a row with a bad id or type, keeping the rest", async () => {
  const zip = buildBackupZip([], [], [], []);
  zip.file("dismissed.csv", "media_id,media_type,title,dismissed_at\n550x,movie,A,\n1,book,B,\n2,tv,C,not a date\n");
  expect((await roundTrip(zip)).dismissed).toEqual([{ mediaId: 2, mediaType: "tv", title: "C" }]);
});
