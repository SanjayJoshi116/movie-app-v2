import JSZip from "jszip";
import { buildBackupZip, readBackupZip, type BackupStudio } from "../backup";
import { diffBackup, pickAll, pickedContents, type AccountSnapshot } from "../backupDiff";

// follow-studios: the backup carries followed studios in followed_studios.csv.

const studios: BackupStudio[] = [
  { companyId: 41077, name: "A24", logoPath: "/a24.png", followedAt: "2024-03-01T10:00:00Z" },
  { companyId: 10342, name: "Studio Ghibli", logoPath: null },
];

const roundTrip = async (zip: JSZip) => readBackupZip(await JSZip.loadAsync(await zip.generateAsync({ type: "uint8array" })));

it("restores every followed studio with its time", async () => {
  const data = await roundTrip(buildBackupZip([], [], [], [], undefined, { followed: [], episodeProgress: [], followedStudios: studios }));
  expect(data.followedStudios).toEqual(studios);
});

it("reads a backup without the file as no studios", async () => {
  const zip = buildBackupZip([], [], [], []);
  zip.remove("followed_studios.csv");
  expect((await roundTrip(zip)).followedStudios).toEqual([]);
});

it("drops a row with a bad id, keeping the rest", async () => {
  const zip = buildBackupZip([], [], [], []);
  zip.file("followed_studios.csv", "company_id,name,logo_path,followed_at\n41077x,A,,\n0,B,,\n7,C,,not a date\n");
  expect((await roundTrip(zip)).followedStudios).toEqual([{ companyId: 7, name: "C", logoPath: null }]);
});

it("compares with the account and restores only the missing ones", async () => {
  const contents = await roundTrip(buildBackupZip([], [], [], [], undefined, { followed: [], episodeProgress: [], followedStudios: studios }));
  const account: AccountSnapshot = {
    watchlist: [], watched: [], ratings: [], didntFinish: [], lists: [], followed: [], episodeProgress: [],
    muted: [], dismissed: [], rewatches: [], hiddenPeople: [], followedStudios: [{ companyId: 41077 }], services: [],
  };
  const diff = diffBackup(contents, account);
  const section = diff.sections.find((s) => s.key === "followedStudios");
  expect(section?.missing.map((r) => r.label)).toEqual(["Studio Ghibli"]);
  expect(pickedContents(contents, pickAll(diff)).followedStudios.map((c) => c.companyId)).toEqual([10342]);
});
