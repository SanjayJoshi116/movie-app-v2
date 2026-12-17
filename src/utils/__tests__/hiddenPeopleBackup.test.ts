import JSZip from "jszip";
import { buildBackupZip, readBackupZip, type BackupHiddenPerson } from "../backup";
import { diffBackup, pickAll, pickedContents, type AccountSnapshot } from "../backupDiff";

// follow-suggestions: the backup carries people hidden from suggestions in hidden_people.csv.

const hidden: BackupHiddenPerson[] = [
  { personId: 287, name: "Brad Pitt", hiddenAt: "2024-03-01T10:00:00Z" },
  { personId: 1136406, name: "Tom Holland" },
];

const roundTrip = async (zip: JSZip) => readBackupZip(await JSZip.loadAsync(await zip.generateAsync({ type: "uint8array" })));

it("restores every hidden person with their time", async () => {
  const data = await roundTrip(buildBackupZip([], [], [], [], undefined, { followed: [], episodeProgress: [], hiddenPeople: hidden }));
  expect(data.hiddenPeople).toEqual(hidden);
});

it("reads a backup without the file as nobody hidden", async () => {
  const zip = buildBackupZip([], [], [], []);
  zip.remove("hidden_people.csv");
  expect((await roundTrip(zip)).hiddenPeople).toEqual([]);
});

it("drops a row with a bad id, keeping the rest", async () => {
  const zip = buildBackupZip([], [], [], []);
  zip.file("hidden_people.csv", "person_id,name,hidden_at\n287x,A,\n0,B,\n7,C,not a date\n");
  expect((await roundTrip(zip)).hiddenPeople).toEqual([{ personId: 7, name: "C" }]);
});

it("compares with the account and restores only the missing ones", async () => {
  const contents = await roundTrip(buildBackupZip([], [], [], [], undefined, { followed: [], episodeProgress: [], hiddenPeople: hidden }));
  const account: AccountSnapshot = {
    watchlist: [], watched: [], ratings: [], didntFinish: [], lists: [], followed: [], episodeProgress: [],
    muted: [], dismissed: [], rewatches: [], hiddenPeople: [{ personId: 287 }], followedStudios: [], services: [],
  };
  const diff = diffBackup(contents, account);
  const section = diff.sections.find((s) => s.key === "hiddenPeople");
  expect(section?.missing.map((r) => r.label)).toEqual(["Tom Holland"]);
  expect(pickedContents(contents, pickAll(diff)).hiddenPeople.map((h) => h.personId)).toEqual([1136406]);
});
