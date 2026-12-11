import { keywordLinks, studioLinks } from "../detailLinks";

// company-keyword-pages: title-details "Detail pages link to studios and keywords".

it("reads movie keywords under keywords and TV keywords under results", () => {
  expect(keywordLinks({ keywords: [{ id: 4379, name: "time loop" }] })).toEqual([{ id: 4379, name: "time loop" }]);
  expect(keywordLinks({ results: [{ id: 818, name: "based on novel" }] })).toEqual([{ id: 818, name: "based on novel" }]);
});

it("hides a missing or malformed list, and drops bad entries", () => {
  expect(keywordLinks(undefined)).toEqual([]);
  expect(keywordLinks({ keywords: "nope" })).toEqual([]);
  expect(studioLinks(null)).toEqual([]);
  expect(studioLinks([{ id: "1", name: "A" }, { id: 2, name: " " }, { id: 3, name: "Kept" }, { id: 3, name: "Dup" }])).toEqual([
    { id: 3, name: "Kept" },
  ]);
});

it("caps studios at 6 and keywords at 20", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `n${i + 1}` }));
  expect(studioLinks(many)).toHaveLength(6);
  expect(keywordLinks({ keywords: many })).toHaveLength(20);
});
