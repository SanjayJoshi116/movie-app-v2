/**
 * Providers that only rent or sell titles, left out of the My services picker
 * (my-services): TMDB's discover returns their rentals for "on this service",
 * so the filter can't be right for them. Ids checked against TMDB's lists for
 * US, IN, DE and GB on 2026-12-16; TMDB doesn't label stores itself.
 */
export const STORE_PROVIDER_IDS: ReadonlySet<number> = new Set([
  2, // Apple TV Store
  3, // Google Play Movies
  7, // Fandango At Home
  10, // Amazon Video
  20, // maxdome Store
  60, // Fandango
  124, // Bookmyshow
  130, // Sky Store
  133, // Videobuster
  192, // YouTube
  1993, // Videoload
  2207, // Verleihshop
  2784, // JustWatch TV Store
]);

export const PROVIDER_SEARCH_URLS: Record<number, (title: string) => string> = {
  8:    (t) => `https://www.netflix.com/search?q=${encodeURIComponent(t)}`,
  9:    (t) => `https://www.primevideo.com/search/?phrase=${encodeURIComponent(t)}`,
  119:  (t) => `https://www.primevideo.com/search/?phrase=${encodeURIComponent(t)}`,
  337:  (t) => `https://www.disneyplus.com/search/${encodeURIComponent(t)}`,
  384:  (t) => `https://www.max.com/search?q=${encodeURIComponent(t)}`,
  1899: (t) => `https://www.max.com/search?q=${encodeURIComponent(t)}`,
  350:  (t) => `https://tv.apple.com/search?term=${encodeURIComponent(t)}`,
  15:   (t) => `https://www.hulu.com/search?q=${encodeURIComponent(t)}`,
  386:  (t) => `https://www.peacocktv.com/search?q=${encodeURIComponent(t)}`,
  531:  (t) => `https://www.paramountplus.com/search/${encodeURIComponent(t)}/`,
  283:  (t) => `https://www.crunchyroll.com/search?q=${encodeURIComponent(t)}`,
};
