## Context

`public/manifest.json` has a name, colors, `start_url: "."` and three icons. nginx serves it, and the CSP's `default-src 'self'` covers it. `/search?q=` reads a title link out of a sentence (`parseTitleLink`), and signing in keeps the address it was sent to.

## Goals / Non-Goals

**Goals:** share from another app, land on the title.

**Non-Goals:** an offline library (a browser-side data store, which this app rules out, plus queued writes that must never reach another account); a service worker; push messages; an install button.

## Decisions

- **`share_target` is a `GET` on `/search` with `text` mapped to `q`.** Android puts a shared link into `text`, usually inside a sentence, which the search already handles. A `POST` would need a service worker.
- **`url` is mapped to its own parameter**, read only when `q` is empty, for platforms that pass the link there. Mapping both to `q` would send it twice. The search page replaces the address, so Back never returns to the shared one.
- **`id` is `/`**, which is what browsers derive from today's `start_url`, so apps already installed stay the same app. `start_url` and `scope` become `/`.
- **Maskable icons are separate files** (192 and 512 pixels) with the mark inside the safe circle on a full background. One file for both purposes would look small where icons aren't masked. They are rendered from `icon.svg`, as the existing ones are.
- **Three shortcuts:** Search, Watchlist, Rate. Each is an ordinary route behind the usual sign-in.

## Risks / Trade-offs

- [An instance on plain HTTP in a home network can't be installed this way] → README says it needs HTTPS.
- [Can't be fully tested here] → a manifest test covers the file; the share is tried on a real Android phone before archiving.
- [Any app can send any text] → it is treated like typed text: page paths are built from parsed ids only.
