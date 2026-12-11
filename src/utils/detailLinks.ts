import { arrayOr, isRecord } from "./appended";

export interface NamedLink {
  id: number;
  name: string;
}

export const STUDIO_LIMIT = 6;
export const KEYWORD_LIMIT = 20;

function namedEntries(raw: unknown, limit: number): NamedLink[] {
  const seen = new Set<number>();
  const out: NamedLink[] = [];
  for (const e of arrayOr<unknown>(raw)) {
    if (!isRecord(e) || !Number.isInteger(e.id) || (e.id as number) <= 0) continue;
    const name = typeof e.name === "string" ? e.name.trim() : "";
    if (!name || seen.has(e.id as number)) continue;
    seen.add(e.id as number);
    out.push({ id: e.id as number, name });
    if (out.length === limit) break;
  }
  return out;
}

/** A detail answer's production companies, checked and capped (company-keyword-pages). */
export const studioLinks = (companies: unknown): NamedLink[] => namedEntries(companies, STUDIO_LIMIT);

/** The appended `keywords` part: movies list them under `keywords`, TV under `results`. */
export function keywordLinks(part: unknown): NamedLink[] {
  if (!isRecord(part)) return [];
  return namedEntries(Array.isArray(part.keywords) ? part.keywords : part.results, KEYWORD_LIMIT);
}
