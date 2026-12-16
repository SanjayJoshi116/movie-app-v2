## Context

`PersonPage` loads movie and TV credits in two requests and renders `MediaCardGrid`s from them. `mergeCredits` makes one entry per title for cast; `mergeCrew` makes one card per title per media type and joins the jobs into the subtitle, dropping the list. `CollectionPage` already shows "Seen" in a card's subtitle and an "N of M seen" line, gated on `useWatchedContext()`'s `hasLoaded && !isLoading`, and counts only parts released by the device's today.

## Goals / Non-Goals

**Goals:** the same reading of "seen" as the collection page, with no request.

**Non-Goals:** adding unseen films to the watchlist in bulk (a filmography is far longer than a franchise); counts per writer, producer or composer; a progress bar.

## Decisions

- **Count films acted in and films directed, nothing else.** The Crew tab mixes every job, so a count over it would mostly measure producer credits. Directing is what the question is about. TV is marked only: watching a show says nothing about a guest spot in one episode.
- **`mergeCrew` keeps `jobs`** on its items, so "directed" is `jobs.includes("Director")`, TMDB's exact job name, and not a search in the joined subtitle ("Assistant Director" is a different job).
- **`seenCount(films, isWatched, today)`** in `personCredits.ts` takes id and date pairs, drops undated and future ones, and returns seen and total. Cast and crew both use it. A total of 0 shows no line.
- **The mark goes into the subtitle** (`"Frances, Seen"`), as on the collection page: it's part of the card's visible text, so the link's name includes it, and it needs no color.
- **Marks are computed in render** from `isWatched`, so they follow a change made in another tab.

## Risks / Trade-offs

- ["Self" appearances in documentaries count as films acted in] → TMDB doesn't tell them apart reliably; they're listed in the same tab the count describes.
