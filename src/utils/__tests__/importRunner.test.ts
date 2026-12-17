import { bulkImport, SessionEndedError } from "../../api/userApi";
import { IMPORT_BATCH, newImportRun, runImport, summarizeImport, type ImportTarget } from "../importRunner";
import { pacedLookup } from "../pacedLookup";

jest.mock("../../api/userApi", () => ({ ...jest.requireActual("../../api/userApi"), bulkImport: jest.fn() }));
jest.mock("../pacedLookup", () => ({ ...jest.requireActual("../pacedLookup"), pacedLookup: jest.fn() }));

const mockBulk = bulkImport as jest.Mock;
const httpError = (status: number) => ({ isAxiosError: true, response: { status, headers: {} } });

type Item = number;
interface Match { id: number }
const target = (collection: "ratings" | "watched", takes: (n: Item) => boolean = () => true): ImportTarget<Item, Match> => ({
  collection,
  entry: (item, match) => (takes(item) ? { mediaId: match.id, title: `T${item}` } : null),
});
const items = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const found = async (n: Item): Promise<Match | null> => ({ id: n });
const sentIds = () => mockBulk.mock.calls.map(([, entries]) => entries.map((e: { mediaId: number }) => e.mediaId));

let current: boolean;
const guard = {
  isCurrent: () => current,
  check: () => { if (!current) throw new SessionEndedError(); },
};
const options = { targets: [target("ratings")], guard, shouldStop: () => false, lookup: found };

beforeEach(() => {
  current = true;
  // The real contract without the pace: one at a time, a failure leaves undefined.
  (pacedLookup as jest.Mock).mockImplementation(async (list: number[], lookup, { onProgress, shouldStop }) => {
    const results: unknown[] = list.map(() => undefined);
    for (let i = 0; i < list.length && !shouldStop(); i++) {
      results[i] = await lookup(list[i]).catch(() => undefined);
      onProgress(i + 1, list.length);
    }
    return { results, missing: 0, failed: 0 };
  });
  mockBulk.mockImplementation(async (_kind, entries: unknown[]) => (
    { added: entries.length, skipped: 0, ignored: 0, overLimit: 0, failed: 0 }
  ));
});

it("writes each batch before looking up the next one", async () => {
  const run = newImportRun<Item, Match>(items(IMPORT_BATCH + 50));
  const writesAt: number[] = [];
  const lookup = async (n: Item) => {
    if (n === IMPORT_BATCH + 1) writesAt.push(mockBulk.mock.calls.length);
    return found(n);
  };
  expect(await runImport(run, { ...options, lookup })).toBe("done");
  expect(writesAt).toEqual([1]);
  expect(sentIds().map((ids) => ids.length)).toEqual([IMPORT_BATCH, 50]);
  expect(summarizeImport(run, options.targets)).toMatchObject({
    notFound: [], unanswered: 0, unsaved: 0, totals: { ratings: { added: IMPORT_BATCH + 50 } },
  });
});

it("a summary taken before a run keeps its counts while the run goes on", async () => {
  const run = newImportRun<Item, Match>(items(10));
  let stop = false;
  const lookup = async (n: Item) => { if (n === 4) stop = true; return found(n); };
  await runImport(run, { ...options, lookup, shouldStop: () => stop });
  const before = summarizeImport(run, options.targets).totals;
  stop = false;
  await runImport(run, { ...options, lookup });
  expect(before.ratings?.added).toBe(4);
  expect(summarizeImport(run, options.targets).totals.ratings?.added).toBe(10);
});

it("keeps what a stopped run found and goes on from there", async () => {
  const run = newImportRun<Item, Match>(items(10));
  const asked: number[] = [];
  let stop = false;
  const lookup = async (n: Item) => {
    asked.push(n);
    if (n === 4) stop = true;
    return found(n);
  };
  expect(await runImport(run, { ...options, lookup, shouldStop: () => stop })).toBe("stopped");
  expect(sentIds()).toEqual([[1, 2, 3, 4]]);
  expect(summarizeImport(run, options.targets).unanswered).toBe(6);

  stop = false;
  const progress: number[] = [];
  expect(await runImport(run, { ...options, lookup, onProgress: (done) => progress.push(done) })).toBe("done");
  expect(asked).toEqual(items(10));
  expect(sentIds()[1]).toEqual([5, 6, 7, 8, 9, 10]);
  expect(progress[0]).toBe(4);
  expect(progress[progress.length - 1]).toBe(10);
});

it("tells titles TMDB doesn't have from those that got no answer, and asks only the latter again", async () => {
  const run = newImportRun<Item, Match>(items(5));
  const answers: Record<number, () => Promise<Match | null>> = {
    2: async () => null,
    3: () => Promise.reject(httpError(404)),
    4: () => Promise.reject(httpError(502)),
  };
  expect(await runImport(run, { ...options, lookup: (n) => (answers[n] ?? (() => found(n)))() })).toBe("done");
  expect(summarizeImport(run, options.targets)).toMatchObject({ notFound: [2, 3], unanswered: 1 });

  const again = jest.fn(found);
  await runImport(run, { ...options, lookup: again });
  expect(again.mock.calls).toEqual([[4]]);
  expect(sentIds()).toEqual([[1, 5], [4]]);
});

it("pauses when nothing answers any more", async () => {
  const run = newImportRun<Item, Match>(items(100));
  const lookup = jest.fn(() => Promise.reject(httpError(502)));
  expect(await runImport(run, { ...options, lookup })).toBe("unanswered");
  expect(lookup.mock.calls.length).toBeLessThan(30);
  expect(mockBulk).not.toHaveBeenCalled();
});

it("sends a refused batch again, only to the collection that refused it", async () => {
  const targets = [target("ratings"), target("watched", (n) => n !== 2)];
  const run = newImportRun<Item, Match>(items(3));
  mockBulk.mockImplementationOnce(async () => ({ added: 3, skipped: 0, ignored: 0, overLimit: 0, failed: 0 }));
  mockBulk.mockImplementationOnce(async () => ({ added: 0, skipped: 0, ignored: 0, overLimit: 0, failed: 2 }));
  await runImport(run, { ...options, targets });
  expect(summarizeImport(run, targets).unsaved).toBe(2);

  await runImport(run, { ...options, targets });
  expect(mockBulk.mock.calls.map(([kind]) => kind)).toEqual(["ratings", "watched", "watched"]);
  const summary = summarizeImport(run, targets);
  expect(summary.unsaved).toBe(0);
  expect(summary.totals.ratings?.added).toBe(3);
  expect(summary.totals.watched).toMatchObject({ added: 2, failed: 0 });
});

it("adds up what went over a collection's limit", async () => {
  const run = newImportRun<Item, Match>(items(3));
  mockBulk.mockResolvedValue({ added: 1, skipped: 0, ignored: 0, overLimit: 2, failed: 0 });
  await runImport(run, options);
  expect(summarizeImport(run, options.targets)).toMatchObject({ unsaved: 0, totals: { ratings: { added: 1, overLimit: 2 } } });
});

it("writes nothing once the session has ended", async () => {
  const run = newImportRun<Item, Match>(items(5));
  const lookup = async (n: Item) => {
    if (n === 3) current = false;
    return found(n);
  };
  await expect(runImport(run, { ...options, lookup })).rejects.toBeInstanceOf(SessionEndedError);
  expect(mockBulk).not.toHaveBeenCalled();
});
