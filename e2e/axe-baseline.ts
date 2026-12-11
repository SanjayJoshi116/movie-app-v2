// axe-checks: known accessibility violations, recorded so the scan can fail on
// new ones. Each entry names the page (as in e2e/axe.spec.ts's table), the axe
// rule, the element's selector as axe reports it, and why it isn't fixed here.
// An entry that stops occurring fails the scan too, so this list only shrinks.
// `desktopOnly` entries are on the sidebar, which the phone layout doesn't show.
// A React useId in a target is written ":r:" (the spec's stableTarget).
//
// Filled from the first survey run (2026-12-11); see BUG_BACKLOG.md item 76.

export interface AxeBaselineEntry {
  page: string;
  rule: string;
  target: string;
  reason: string;
  desktopOnly?: boolean;
}

const AVATAR_CONTRAST =
  "Fallback avatar initials: white on the avatarColor palette (#16a085 for the e2e user, 3.28:1; 18px bold " +
  "is under the large-text size). Needs a darker palette, a design change (backlog 76).";
const AVATAR_NAME =
  "Sidebar profile button is labelled \"Edit profile\" but shows the initials; speech users see letters the " +
  "name lacks. aria-hidden doesn't help (the rule reads visible text). Needs a label decision (backlog 76).";
const MENU_CONTRAST =
  "Selected sidebar menu item: gold text on the selected-item fill, 4.0:1 dark, 1.59:1 light. Theme Menu " +
  "token change (backlog 76).";

/** Signed-in pages: every one shows the desktop sidebar avatar. */
const SIGNED_IN = [
  "home", "movies", "tv", "anime", "people", "search", "calendar", "recommendations", "watchlist", "watched",
  "didnt-finish", "rate-queue", "ratings", "lists", "list-detail", "following", "stats", "welcome", "movie",
  "tv-show", "person", "collection", "company", "keyword", "not-found",
];

/** Page → its highlighted sidebar entry's selector. */
const MENU_SELECTED: Record<string, string> = {
  movies: 'a[href$="movies"]', tv: 'a[href="/tv"]', anime: 'a[href$="anime"]', people: 'a[href$="people"]',
  calendar: 'a[href$="calendar"]', recommendations: 'a[href$="recommendations"]',
  watchlist: 'a[href$="watchlist"]', watched: 'a[href$="watched"]', "didnt-finish": 'a[href$="watched"]',
  "rate-queue": 'a[href$="watched"]', ratings: 'a[href$="watched"]', lists: 'a[href$="lists"]',
  "list-detail": 'a[href$="lists"]', following: 'a[href$="following"]', stats: 'a[href$="stats"]',
};

export const AXE_BASELINE: AxeBaselineEntry[] = [
  ...SIGNED_IN.flatMap((page) => [
    { page, rule: "color-contrast", target: ".ant-avatar-string", reason: AVATAR_CONTRAST, desktopOnly: true },
    { page, rule: "label-content-name-mismatch", target: ".sidebar-avatar-btn", reason: AVATAR_NAME, desktopOnly: true },
  ]),
  ...Object.entries(MENU_SELECTED).map(([page, link]) => ({
    page, rule: "color-contrast", target: `.ant-menu-title-content > ${link}`, reason: MENU_CONTRAST, desktopOnly: true,
  })),
  {
    page: "undo-change", rule: "color-contrast", target: "button > span",
    reason: "\"Secure my account\" is antd's danger primary button: white on #dc4446 (4.23:1) dark, #ff4d4f (3.26:1) " +
      "light. Theme colorError change (backlog 76).",
  },
  {
    page: "list-detail", rule: "color-contrast", target: 'button[aria-describedby=":r:"] > span:nth-child(2)',
    reason: "\"Delete List\" danger text button: #dc4446 on dark 3.93:1, #ff4d4f on light 3.21:1. Same colorError change " +
      "(backlog 76).",
  },
  {
    page: "collection", rule: "label-content-name-mismatch", target: ".card-link",
    reason: "A poster-less card's link is named by its title, but shows PosterPlaceholder's \"No Image\" and the " +
      "year too. Needs a CardLink/placeholder naming decision (backlog 76).",
  },
];
