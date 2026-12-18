import { postLoginPath, loginRedirectState } from "../postLoginPath";

describe("postLoginPath", () => {
  it("keeps the query string and hash of the original location", () => {
    expect(postLoginPath({ from: { pathname: "/search", search: "?tab=people", hash: "#top" } })).toBe(
      "/search?tab=people#top"
    );
  });

  it("keeps a shared link's whole address (installable-app share target)", () => {
    const search = "?q=Fight+Club+https%3A%2F%2Fwww.imdb.com%2Ftitle%2Ftt0137523%2F&url=";
    expect(postLoginPath({ from: { pathname: "/search", search } })).toBe(`/search${search}`);
  });

  it("returns the bare path when there is no query or hash", () => {
    expect(postLoginPath({ from: { pathname: "/stats" } })).toBe("/stats");
  });

  it.each([null, undefined, {}, { from: null }])("falls back to /home for state %p", (state) => {
    expect(postLoginPath(state)).toBe("/home");
  });

  it.each(["/login", "/register", "/forgot-password"])("ignores an auth page (%s) as from, to avoid a loop", (pathname) => {
    expect(postLoginPath({ from: { pathname, search: "?x=1" } })).toBe("/home");
  });

  // A crafted link (https://<site>//evil.example/x) reaches the guard with a
  // pathname naming another site; React Router 7 throws on it, crashing the app.
  it.each(["//evil.example/x", "/\\evil.example/x", "/\t/evil.example/x", "/\n/evil.example", "https://evil.example/x", "evil.example/x"])(
    "falls back to /home for a path that leaves the site (%p)",
    (pathname) => {
      expect(postLoginPath({ from: { pathname, search: "?q=1" } })).toBe("/home");
    },
  );

  it("falls back to /home when the saved parts aren't strings", () => {
    expect(postLoginPath({ from: { pathname: ["/stats"] } })).toBe("/home");
    expect(postLoginPath({ from: { pathname: "/stats", search: { q: 1 }, hash: 2 } })).toBe("/stats");
  });

  it("keeps an in-app path whose query or hash holds another address", () => {
    expect(postLoginPath({ from: { pathname: "/search", search: "?url=//evil.example", hash: "#//x" } })).toBe(
      "/search?url=//evil.example#//x",
    );
  });
});

describe("loginRedirectState", () => {
  const from = { pathname: "/lists/7", search: "", hash: "" };
  it("carries the page when this tab didn't sign out (a link opened while signed out)", () => {
    expect(loginRedirectState(from, false)).toEqual({ from });
    expect(loginRedirectState(from, undefined)).toEqual({ from });
  });
  it("drops it after a sign-out in this tab", () => {
    expect(loginRedirectState(from, true)).toBeNull();
    expect(postLoginPath(loginRedirectState(from, true))).toBe("/home");
  });
});

