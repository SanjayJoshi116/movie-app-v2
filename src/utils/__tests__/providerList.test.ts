import { mergeProviders } from "../providerList";

const entry = (id: number, name: string, ranks: Record<string, number>, fallback = 99) => ({
  provider_id: id, provider_name: name, logo_path: `/${id}.jpg`, display_priority: fallback, display_priorities: ranks,
});

it("merges both lists once each, in the region's own order", () => {
  const movie = [entry(8, "Netflix", { US: 5, IN: 1 }), entry(119, "Prime", { IN: 4 })];
  const tv = [entry(8, "Netflix", { US: 5, IN: 1 }), entry(232, "Zee5", {}, 2)];
  expect(mergeProviders([movie, tv], "IN").map((s) => s.name)).toEqual(["Netflix", "Zee5", "Prime"]);
});

it("drops entries without an id or a name", () => {
  const junk = [null, "x", { provider_id: "8", provider_name: "A" }, { provider_id: 9, provider_name: " " }, { provider_id: 1, provider_name: "Ok" }];
  expect(mergeProviders([junk, undefined], "US")).toEqual([{ providerId: 1, name: "Ok", logoPath: null }]);
});
