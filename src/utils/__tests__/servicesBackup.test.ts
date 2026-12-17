import JSZip from "jszip";
import { buildBackupZip, readBackupZip, type BackupService } from "../backup";
import { diffBackup, pickAll, pickedContents, type AccountSnapshot } from "../backupDiff";

// my-services: the backup carries the user's streaming services in services.csv.

const services: BackupService[] = [
  { providerId: 8, name: "Netflix", logoPath: "/n.jpg", addedAt: "2026-03-01T10:00:00Z" },
  { providerId: 119, name: "Amazon Prime Video", logoPath: null },
];

const roundTrip = async (zip: JSZip) => readBackupZip(await JSZip.loadAsync(await zip.generateAsync({ type: "uint8array" })));
const backupWith = (saved: BackupService[]) =>
  roundTrip(buildBackupZip([], [], [], [], undefined, { followed: [], episodeProgress: [], services: saved }));

it("restores every service with its time", async () => {
  expect((await backupWith(services)).services).toEqual(services);
});

it("reads a backup without the file as no services", async () => {
  const zip = buildBackupZip([], [], [], []);
  zip.remove("services.csv");
  expect((await roundTrip(zip)).services).toEqual([]);
});

it("drops a row with a bad id, keeping the rest", async () => {
  const zip = buildBackupZip([], [], [], []);
  zip.file("services.csv", "provider_id,name,logo_path,added_at\n8x,A,,\n0,B,,\n11,MUBI,,not a date\n");
  expect((await roundTrip(zip)).services).toEqual([{ providerId: 11, name: "MUBI", logoPath: null }]);
});

it("compares with the account and restores only the missing ones", async () => {
  const contents = await backupWith(services);
  const account: AccountSnapshot = {
    watchlist: [], watched: [], ratings: [], didntFinish: [], lists: [], followed: [], episodeProgress: [],
    muted: [], dismissed: [], rewatches: [], hiddenPeople: [], followedStudios: [], services: [{ providerId: 8 }],
  };
  const diff = diffBackup(contents, account);
  expect(diff.sections.find((s) => s.key === "services")?.missing.map((r) => r.label)).toEqual(["Amazon Prime Video"]);
  expect(pickedContents(contents, pickAll(diff)).services.map((s) => s.providerId)).toEqual([119]);
});
