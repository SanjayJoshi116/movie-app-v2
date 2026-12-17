import {
  addBulkResult, bulkImport, emptyBulkResult, type BulkImportEntry, type BulkImportResult, type SessionGuard,
} from "../api/userApi";
import { pacedLookup } from "./pacedLookup";
import { isNotFound } from "./settled";

/** Titles looked up before their batch is written. */
export const IMPORT_BATCH = 200;
/** Failed tries in a row after which the run pauses: TMDB or the server is down. */
const MAX_SILENT_TRIES = 20;

export type ImportCollection = "ratings" | "watched" | "watchlist";

/** One collection an import writes to. */
export interface ImportTarget<T, M> {
  collection: ImportCollection;
  /** The entry for a matched title, or null when it doesn't go here. */
  entry: (item: T, match: M) => BulkImportEntry | null;
}

interface Written {
  done: Set<number>;
  totals: BulkImportResult;
}

/** An import's answers and writes so far, so that a stopped run goes on from there. */
export interface ImportRun<T, M> {
  items: T[];
  /** By position: the match, null when TMDB has none, undefined while unanswered. */
  answers: (M | null | undefined)[];
  written: Map<ImportCollection, Written>;
}

export const newImportRun = <T, M>(items: T[]): ImportRun<T, M> => ({
  items,
  answers: Array.from({ length: items.length }, () => undefined),
  written: new Map(),
});

/** `unanswered`: paused because nothing answered any more. */
export type ImportOutcome = "done" | "stopped" | "unanswered";

/**
 * Looks every unanswered title up at the shared pace and writes each batch
 * before the next one starts, so a stop, a closed tab or a lost connection
 * keeps what was done. Updates `run` in place; calling it again goes on with
 * what is missing: titles not answered, and batches the server didn't take. A
 * stop still writes the titles already found. Rejects with SessionEndedError
 * once the guard's session has ended, and writes nothing after that.
 */
export async function runImport<T, M>(
  run: ImportRun<T, M>,
  {
    lookup, targets, guard, shouldStop, onProgress,
  }: {
    /** Null when TMDB doesn't have the title. */
    lookup: (item: T) => Promise<M | null>;
    targets: ImportTarget<T, M>[];
    guard: SessionGuard;
    shouldStop: () => boolean;
    /** Titles gone through, of all in the file. */
    onProgress?: (done: number, total: number) => void;
  },
): Promise<ImportOutcome> {
  const { items, answers } = run;
  let silentTries = 0;
  const halted = () => shouldStop() || silentTries >= MAX_SILENT_TRIES || !guard.isCurrent();

  const ask = async (index: number): Promise<M | null> => {
    try {
      const match = await lookup(items[index]!);
      silentTries = 0;
      return match;
    } catch (err) {
      if (isNotFound(err)) {
        silentTries = 0;
        return null;
      }
      silentTries++;
      throw err;
    }
  };

  const write = async (indexes: number[]) => {
    for (const { collection, entry } of targets) {
      const written = run.written.get(collection) ?? { done: new Set<number>(), totals: emptyBulkResult() };
      run.written.set(collection, written);
      const sent: number[] = [];
      const entries: BulkImportEntry[] = [];
      for (const index of indexes) {
        const match = answers[index];
        const e = match && !written.done.has(index) ? entry(items[index]!, match) : null;
        if (!e) continue;
        sent.push(index);
        entries.push(e);
      }
      if (entries.length === 0) continue;
      guard.check();
      // A batch fits one request, which the server takes or refuses whole.
      const result = await bulkImport(collection, entries, { guard });
      guard.check();
      if (result.failed > 0) continue; // left for the next run
      sent.forEach((index) => written.done.add(index));
      addBulkResult(written.totals, result);
    }
  };

  // Titles an earlier run found but couldn't write, in as few batches as they fill.
  const found = answers.flatMap((a, index) =>
    a && targets.some(({ collection }) => !run.written.get(collection)?.done.has(index)) ? [index] : []);
  for (let i = 0; i < found.length; i += IMPORT_BATCH) await write(found.slice(i, i + IMPORT_BATCH));

  const pending = answers.flatMap((a, index) => (a === undefined ? [index] : []));
  const before = items.length - pending.length;
  onProgress?.(before, items.length);
  for (let i = 0; i < pending.length && !halted(); i += IMPORT_BATCH) {
    const batch = pending.slice(i, i + IMPORT_BATCH);
    const { results } = await pacedLookup(batch, ask, {
      shouldStop: halted,
      onProgress: (done) => onProgress?.(before + i + done, items.length),
    });
    guard.check();
    batch.forEach((index, j) => { answers[index] = results[j]; });
    await write(batch);
  }
  guard.check();
  if (!answers.includes(undefined)) return "done";
  if (shouldStop()) return "stopped";
  return silentTries >= MAX_SILENT_TRIES ? "unanswered" : "done";
}

export interface ImportSummary<T> {
  /** Titles TMDB doesn't have. */
  notFound: T[];
  /** Titles not looked up yet, or that got no answer. */
  unanswered: number;
  /** Titles found whose batch the server didn't take, in any collection. */
  unsaved: number;
  totals: Partial<Record<ImportCollection, BulkImportResult>>;
}

export function summarizeImport<T, M>(run: ImportRun<T, M>, targets: ImportTarget<T, M>[]): ImportSummary<T> {
  const notFound: T[] = [];
  let unanswered = 0;
  let unsaved = 0;
  run.items.forEach((item, index) => {
    const match = run.answers[index];
    if (match === undefined) unanswered++;
    else if (match === null) notFound.push(item);
    else if (targets.some((t) => t.entry(item, match) && !run.written.get(t.collection)?.done.has(index))) unsaved++;
  });
  const totals: ImportSummary<T>["totals"] = {};
  // Copies: the run keeps adding into its own, so a summary taken before a run stays as it was.
  run.written.forEach((w, collection) => { totals[collection] = { ...w.totals }; });
  return { notFound, unanswered, unsaved, totals };
}
