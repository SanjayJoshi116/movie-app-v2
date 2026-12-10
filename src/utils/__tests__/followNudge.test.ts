import { nudgeCandidates } from "../followNudge";

const person = (id: number, extra: Record<string, unknown> = {}) => ({ id, name: `P${id}`, profile_path: null, ...extra });

describe("nudgeCandidates", () => {
  it("offers a movie's directors, at most two, then the lead", () => {
    const got = nudgeCandidates("movie", {
      credits: {
        crew: [person(1, { job: "Director" }), person(2, { job: "Director" }), person(3, { job: "Director" })],
        cast: [person(20, { order: 1 }), person(10, { order: 0 })],
      },
    });
    expect(got.map((c) => [c.id, c.role, c.scope])).toEqual([
      [1, "Director", "directing_writing"], [2, "Director", "directing_writing"], [10, "Lead", "acting"],
    ]);
  });

  it("offers a show's creators then its lead", () => {
    const got = nudgeCandidates("tv", {
      created_by: [person(5, { profile_path: "/c.jpg" })],
      aggregate_credits: { cast: [person(7, { order: 0 })] },
    });
    expect(got).toEqual([
      { id: 5, name: "P5", profilePath: "/c.jpg", role: "Creator", scope: "directing_writing" },
      { id: 7, name: "P7", profilePath: null, role: "Lead", scope: "acting" },
    ]);
  });

  it("a director who stars is offered once, as the director", () => {
    const got = nudgeCandidates("movie", {
      credits: { crew: [person(1, { job: "Director" })], cast: [person(1, { order: 0 })] },
    });
    expect(got.map((c) => [c.id, c.role])).toEqual([[1, "Director"]]);
  });

  it("ignores non-director crew and malformed people", () => {
    const got = nudgeCandidates("movie", {
      credits: { crew: [person(1, { job: "Producer" }), { id: "x", job: "Director" }], cast: [] },
    });
    expect(got).toEqual([]);
  });

  it("is empty without credits", () => {
    expect(nudgeCandidates("movie", {})).toEqual([]);
    expect(nudgeCandidates("tv", { created_by: null, aggregate_credits: null })).toEqual([]);
    expect(nudgeCandidates("movie", null)).toEqual([]);
  });
});
