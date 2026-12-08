import { formatWait, parseRetryAfter } from "../retryWait";

describe("parseRetryAfter", () => {
  it("reads positive seconds", () => {
    expect(parseRetryAfter("2580")).toBe(2580);
    expect(parseRetryAfter(40)).toBe(40);
    expect(parseRetryAfter(" 12 ")).toBe(12);
    expect(parseRetryAfter("1.2")).toBe(2);
  });

  it.each([undefined, null, "", "abc", "0", "-5", "Wed, 21 Oct 2026 07:28:00 GMT", "12abc", 0, -3, NaN, {}])(
    "returns null for %p",
    (value) => {
      expect(parseRetryAfter(value)).toBeNull();
    },
  );
});

describe("formatWait", () => {
  it("rounds minutes up", () => {
    expect(formatWait(2580)).toBe("43 min");
    expect(formatWait(1981)).toBe("34 min");
    expect(formatWait(60)).toBe("1 min");
    expect(formatWait(61)).toBe("2 min");
  });

  it("shows seconds under one minute", () => {
    expect(formatWait(40)).toBe("40 seconds");
    expect(formatWait(1)).toBe("1 second");
    expect(formatWait(0.2)).toBe("1 second");
  });
});
