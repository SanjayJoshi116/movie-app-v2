import { cleanMessage, crashReport, MESSAGE_MAX, routePattern } from "../crashReport";

// crash-screen-actions: the copyable report carries the route's pattern,
// never a value from the address.

describe("routePattern", () => {
  test("swaps route values for their names", () => {
    expect(routePattern("/movie/550", { id: "550" })).toBe("/movie/:id");
    expect(routePattern("/lists/7", { id: "7" })).toBe("/lists/:id");
    expect(routePattern("/watched/rate", {})).toBe("/watched/rate");
  });

  test("a mailed link keeps neither its user id nor its token", () => {
    const out = routePattern("/reset-password/abc/def-123", { uid: "abc", token: "def-123" });
    expect(out).toBe("/reset-password/:uid/:token");
    expect(out).not.toContain("abc");
    expect(out).not.toContain("def");
  });

  test("an unmatched segment on a mailed link leaves only the first segment", () => {
    expect(routePattern("/verify-email/secret-token", {})).toBe("/verify-email");
  });

  test("a splat value becomes *", () => {
    expect(routePattern("/no/such/page", { "*": "no/such/page" })).toBe("/*");
  });
});

describe("cleanMessage", () => {
  test("cuts query strings out", () => {
    const out = cleanMessage("GET /api/tmdb/x?request_token=abc failed");
    expect(out).toBe("GET /api/tmdb/x?… failed");
    expect(out).not.toContain("abc");
  });

  test("caps long messages", () => {
    const out = cleanMessage("x".repeat(MESSAGE_MAX + 50));
    expect(out).toHaveLength(MESSAGE_MAX + 1);
    expect(out.endsWith("…")).toBe(true);
  });
});

test("crashReport has four lines and nothing from the address", () => {
  const err = new TypeError("Cannot read properties of undefined (reading 'x') at /x?token=zzz");
  const text = crashReport(
    err, "/reset-password/abc/def", { uid: "abc", token: "def" }, new Date("2026-12-12T10:00:00Z"),
  );
  const lines = text.split("\n");
  expect(lines).toHaveLength(4);
  expect(lines[0]).toMatch(/^CINE DB /);
  expect(lines[1]).toBe("Route: /reset-password/:uid/:token");
  expect(lines[2]).toBe("Error: TypeError: Cannot read properties of undefined (reading 'x') at /x?…");
  expect(lines[3]).toBe("Time: 2026-12-12T10:00:00.000Z");
  expect(text).not.toContain("abc");
  expect(text).not.toContain("zzz");
});
