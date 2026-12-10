import JSZip from "jszip";
import { buildBackupZip, readBackupZip, type BackupMuted } from "../backup";

// mute-notification-items: the backup carries muted titles in muted.csv.

const muted: BackupMuted[] = [
  { mediaId: 550, mediaType: "movie", title: "Fight Club", mutedAt: "2024-03-01T10:00:00Z" },
  { mediaId: 1396, mediaType: "tv", title: "Breaking Bad", mutedAt: "2024-02-01T10:00:00Z" },
  { mediaId: 7, mediaType: "movie", title: "=cmd" },
];

const roundTrip = async (zip: JSZip) => readBackupZip(await JSZip.loadAsync(await zip.generateAsync({ type: "uint8array" })));

it("restores every muted title with its time", async () => {
  const data = await roundTrip(buildBackupZip([], [], [], [], undefined, { followed: [], episodeProgress: [], muted }));
  expect(data.muted).toEqual(muted);
});

it("reads a backup without the file as no mutes", async () => {
  const zip = buildBackupZip([], [], [], []);
  zip.remove("muted.csv");
  expect((await roundTrip(zip)).muted).toEqual([]);
});

it("drops a row with a bad id or type, keeping the rest", async () => {
  const zip = buildBackupZip([], [], [], []);
  zip.file("muted.csv", "media_id,media_type,title,muted_at\n550x,movie,A,\n1,book,B,\n2,tv,C,not a date\n");
  expect((await roundTrip(zip)).muted).toEqual([{ mediaId: 2, mediaType: "tv", title: "C" }]);
});
