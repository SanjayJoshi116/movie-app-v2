## Why

The spoiler shield leaves two hints in view. A hidden episode still shows its TMDB score, and a 9.9 among 8s gives away the big episode. Specials are never hidden, yet one that aired after the finale can name the ending in its title (ideas.md 1a and 1b, from the `spoiler-shield` review).

## What Changes

- A hidden episode no longer shows its score. Its number, air date and runtime stay.
- While the shield applies, every special is hidden too, each with the same "Show details" control as any other episode.
- Revealing an episode shows its score along with its title, still and overview.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `spoiler-shield`: the score becomes hidden content, and specials are hidden.

## Impact

- `src/components/EpisodeGuide.tsx`, `src/utils/spoilerShield.ts` and their tests. No backend change, no new request, no new setting.
