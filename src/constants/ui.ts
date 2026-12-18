export const pageVariants = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -16 },
};

export const IMG_URL = "https://image.tmdb.org/t/p/w500";

/** Grid poster cards (shown ~150-220 px wide): about half the bytes of w500. */
export const POSTER_URL = "https://image.tmdb.org/t/p/w342";

export const POSTER_THUMB_URL = "https://image.tmdb.org/t/p/w185";

export const STILL_URL = "https://image.tmdb.org/t/p/w300";

export const LOGO_URL = "https://image.tmdb.org/t/p/w92";

/** Hero and detail-page backdrops; `original` is often 3840 px and several MB. */
export const BACKDROP_URL = "https://image.tmdb.org/t/p/w1280";

/** Full resolution, only for the full-screen image preview. */
export const BACKDROP_ORIGINAL_URL = "https://image.tmdb.org/t/p/original";

/** YouTube trailer thumbnail (`TrailerEmbed`); its host is in the nginx CSP img-src. */
export const YT_THUMB_URL = (key: string) => `https://i.ytimg.com/vi/${key}/hqdefault.jpg`;

export const RATING_GOLD = "#f5c518";
/** Light theme's links and wordmark: gold on cream measures 1.5:1, brass 5.4:1. */
export const LINK_BRASS = "#7d5f00";
/** The gold accent as an inline icon or text color: gold in dark, brass in
 *  light (the `--accent` variable App.css sets per theme on body). Inline, so
 *  it outranks antd's hover colors; no hook, so no context re-renders. */
export const ACCENT_COLOR = "var(--accent)";
export const WATCHED_GREEN = "#52c41a";
export const RATING_WARN = "#faad14";
export const RATING_BAD = "#ff4d4f";
/** Text on a `ratingColor()` fill: white measures 1.9 to 3.3:1 on the three, black at least 6.4:1. */
export const ON_SCORE_TEXT = "#000";

/** "In watchlist" icon state. A state color like WATCHED_GREEN, not a theme
 *  token: antd's colorPrimary here is gold, the same as an idle icon in dark mode. */
export const IN_WATCHLIST_BLUE = "#1677ff";
/** Text on a RATING_GOLD (or Stats' blue) badge, whose fill is the same in both themes. */
export const ON_GOLD_TEXT = "#000";
/** The same for a nav count `Badge`, gold or green: antd's white digits were 1.6:1 and 2.3:1. */
export const BADGE_STYLES = { indicator: { color: ON_GOLD_TEXT } };
/** Initials on an `avatarColor()` background, which doesn't change with the theme. */
export const AVATAR_INITIALS_TEXT = "#fff";
