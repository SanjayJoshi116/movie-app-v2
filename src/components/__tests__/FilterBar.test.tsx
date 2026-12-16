import { render, screen } from "@testing-library/react";
import FilterBar from "../FilterBar";

// Backlog 90: without a name, a screen reader hears only the current value.
it("names its sort and type selects", () => {
  render(
    <FilterBar
      search={{ id: "t-search", value: "", onChange: () => undefined, placeholder: "Search" }}
      sort={{ value: "added", onChange: () => undefined, options: [{ value: "added", label: "Date added" }] }}
      typeFilter={{ value: "all", onChange: () => undefined }}
      showClear={false}
      onClear={() => undefined}
    />,
  );
  expect(screen.getByRole("combobox", { name: "Sort by" })).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Type" })).toBeInTheDocument();
});
