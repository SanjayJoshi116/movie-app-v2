/**
 * Text for matching a typed search against titles and names
 * (accent-insensitive-search): accents removed, letters that Unicode doesn't
 * decompose folded to their plain spelling, lower-cased. "Amélie" and
 * "amelie" fold alike, as do "Søstrene" and "sostrene".
 */

// Letters NFD leaves whole, so the mark strip can't reach them.
const UNDECOMPOSED: Record<string, string> = {
  ø: "o", Ø: "o", æ: "ae", Æ: "ae", œ: "oe", Œ: "oe", ß: "ss", ẞ: "ss",
  ł: "l", Ł: "l", đ: "d", Đ: "d", ı: "i",
};
const UNDECOMPOSED_RE = /[øØæÆœŒßẞłŁđĐı]/g;
const MARKS_RE = /\p{M}+/gu;

// Titles are folded on every keystroke's filter pass; caching the result keeps
// a 20,000-title library from being normalized again per key. Capped, and
// simply emptied when full: the next pass refills what's still shown.
const CACHE_LIMIT = 50_000;
const cache = new Map<string, string>();

export function foldText(text: string): string {
  const hit = cache.get(text);
  if (hit !== undefined) return hit;
  const folded = text
    .normalize("NFD")
    .replace(MARKS_RE, "")
    .replace(UNDECOMPOSED_RE, (c) => UNDECOMPOSED[c] ?? c)
    .toLowerCase();
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(text, folded);
  return folded;
}

/** Whether `text` contains the typed query, ignoring case, accents and the
 *  query's surrounding whitespace. An empty query matches everything. */
export function matchesQuery(text: string, query: string): boolean {
  const q = foldText(query.trim());
  return q === "" || foldText(text).includes(q);
}
