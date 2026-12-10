## Context

`filter_new(items, limit=12)` returns the first 12 candidates not excluded or already reserved, and reserves exactly those (`seen`). Personalized clusters score all candidates and keep `scored[:12]`, merged by label through `_add_or_merge_section`. Stored sections are `{key, label, items}`; the page renders all `items` in a `SectionRow` and filters them with `toFilteredSections`. `_serve_sections` (from `watchlist-in-recs`, extended by `dismiss-recommendations`) filters the stored row when served.

## Goals / Non-Goals

**Goals:** up to 3 groups of 12 per section from data already fetched; disjoint sections when served; dismissal gaps filled.

**Non-Goals:** fetching more pages from TMDB to deepen reserves; persisting the shown group across visits (it resets each visit, so the default view stays the ranked best 12); rotating followed-people "New from" sections (they already list all new work in date order).

## Decisions

- **Shape unchanged: `items` just gets longer.** The first `SECTION_LIMIT` (12) items are the head; the rest (≤ `SECTION_RESERVE` 24) the tail. Rows stored before this change (12 items) are valid as-is; no migration, no new field, no frontend branch.
  - Alternative: a separate `reserve` array. Rejected: every consumer (filters, counts, snapshot) would have to merge two lists, and old rows would need a default.
- **Compute:** `filter_new(items)` walks candidates skipping excluded/`seen`/duplicates; the first 12 are the head and go into `seen`; it continues collecting up to 24 more tail items that are not excluded and not in `seen` *at that moment*, without reserving them. Clusters keep `scored[:36]`; `_add_or_merge_section` merges by label keeping heads first (existing head + added head up to 12) then tails, deduped, total ≤ 36, and returns only the shown head for reservation.
- **Serve-time de-duplication** in `_serve_sections`, after the watchlist/dismissed removal: collect every section's head keys (in order); then walk sections in order, dropping from each tail any key in a head set or already claimed by an earlier tail. Removal from a head (watchlist/dismissed) promotes the first tail item naturally, because the frontend shows the first 12 of what is served.
- **Frontend:** `SectionRow` gets `pageSize = 12` and a per-section `page` state; the offset is derived (`page × 12`, or 0 once that is past the end, e.g. after a filter shrank the section); shows `items.slice(offset, offset + 12)`; "Show others" (`Button`, text "Show others", `aria-label="Show others: <label>"`) advances `offset` by 12, wrapping to 0. Hidden when `items.length <= 12`. Followed ("New from", `mutable`) sections never rotate. A dismissal removes the item from section state, so the window refills from the tail on the same render. The page's "N titles" count, if shown, counts the filtered whole.
- **Animation:** the swap is a plain re-render; no new motion, so reduced-motion rules need nothing new.

## Risks / Trade-offs

- [Row size ~3×] → ~15 sections × 36 small items ≈ 50–70 KB of JSON per user, read once per page load; acceptable for a JSONField.
- [Tail quality lower than head] → it's the same ranking order, shown only on request.
- [Reserve overlap across sections makes some tails short] → expected; a short tail just means fewer groups.
