import { applySnapshotFields, scoreChanged, snapshotUpdate } from "../librarySnapshot";

const loaded = { title: "Dune", posterPath: "/dune.jpg", voteAverage: 7.4 };
const current = { title: "Dune", posterPath: "/dune.jpg", voteAverage: 7.4 };

describe("snapshotUpdate", () => {
  it("sends nothing for a title not in the library", () => {
    expect(snapshotUpdate([], loaded)).toBeNull();
  });

  it("sends nothing when every copy is current", () => {
    expect(snapshotUpdate([current, { title: "Dune" }], loaded)).toBeNull();
  });

  it("sends when a score stored as 0 now has a value", () => {
    expect(snapshotUpdate([{ ...current, voteAverage: 0 }], loaded)).toEqual(loaded);
  });

  it("ignores a score change under 0.1", () => {
    expect(snapshotUpdate([{ ...current, voteAverage: 7.31 }], { ...loaded, voteAverage: 7.36 })).toBeNull();
  });

  it("sends a score change of 0.1 or more", () => {
    expect(snapshotUpdate([{ ...current, voteAverage: 7.3 }], loaded)).not.toBeNull();
  });

  it("sends when a poster was added", () => {
    expect(snapshotUpdate([{ ...current, posterPath: null }], loaded)).toEqual(loaded);
  });

  it("never sends to erase a poster", () => {
    expect(snapshotUpdate([current], { ...loaded, posterPath: null })).toBeNull();
    expect(snapshotUpdate([current], { ...loaded, posterPath: "  " })).toBeNull();
  });

  it("sends a renamed title, including for a rating's copy", () => {
    expect(snapshotUpdate([{ title: "Dune: Part One" }], loaded)).toEqual(loaded);
  });

  it("sends nothing when the load carries no title", () => {
    expect(snapshotUpdate([{ ...current, voteAverage: 0 }], { ...loaded, title: "  " })).toBeNull();
    expect(snapshotUpdate([{ ...current, voteAverage: 0 }], { ...loaded, title: undefined })).toBeNull();
  });

  it("treats a missing or bad loaded score as unknown", () => {
    for (const voteAverage of [null, undefined, Number.NaN, 11, -1]) {
      expect(snapshotUpdate([{ ...current, voteAverage: 0 }], { ...loaded, voteAverage })).toBeNull();
    }
  });

  it("trims the loaded title", () => {
    expect(snapshotUpdate([current], { ...loaded, title: " Dune " })).toBeNull();
  });

  it("is stale when any one of several copies is", () => {
    expect(snapshotUpdate([current, { ...current, voteAverage: 0 }], loaded)).toEqual(loaded);
  });
});

describe("scoreChanged", () => {
  it("applies the 0.1 step and the from-0 rule", () => {
    expect(scoreChanged(0, 0.05)).toBe(true);
    expect(scoreChanged(7.31, 7.36)).toBe(false);
    expect(scoreChanged(7.3, 7.4)).toBe(true);
    expect(scoreChanged(7.4, 7.3)).toBe(true);
  });
});

describe("applySnapshotFields", () => {
  it("applies only the fields that differ under the rules", () => {
    const row = { title: "Old", posterPath: "/old.jpg", voteAverage: 7.3, addedAt: "x" };
    expect(applySnapshotFields(row, { title: "New", posterPath: null, voteAverage: 7.35 }))
      .toEqual({ title: "New", posterPath: "/old.jpg", voteAverage: 7.3, addedAt: "x" });
    expect(applySnapshotFields(row, { title: "New", posterPath: "/new.jpg", voteAverage: 8 }))
      .toEqual({ title: "New", posterPath: "/new.jpg", voteAverage: 8, addedAt: "x" });
  });

  it("gives a rating only its title", () => {
    const rating = { title: "Old", userRating: 8 };
    expect(applySnapshotFields(rating, { title: "New", posterPath: "/p.jpg", voteAverage: 7 }))
      .toEqual({ title: "New", userRating: 8 });
  });
});
