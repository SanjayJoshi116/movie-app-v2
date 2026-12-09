import { render, screen } from "@testing-library/react";
import { DAILY_TITLE_FETCHES, TmdbBudgetNote, forYouBudgetText, statsBudgetText } from "../TmdbBudgetNote";

test("shows the Stats note when titles wait and the budget is spent", () => {
  render(<TmdbBudgetNote pending={4000} spent text={statsBudgetText} />);
  expect(screen.getByRole("status")).toHaveTextContent(
    "Details for 4,000 titles are still being fetched; more tomorrow.",
  );
});

test("names a single title in the singular", () => {
  render(<TmdbBudgetNote pending={1} spent text={forYouBudgetText} />);
  expect(screen.getByText(/details for the other 1 title are fetched tomorrow/)).toBeInTheDocument();
});

test("never promises more than one day's fetches for tomorrow", () => {
  expect(forYouBudgetText(DAILY_TITLE_FETCHES)).toMatch(/the other 1,000 titles are fetched tomorrow/);
  expect(forYouBudgetText(2500)).toBe(
    "For You is built from part of your library for now; 2,500 titles still need details, and up to 1,000 are fetched each day.",
  );
});

test.each([
  ["budget left", 40, false],
  ["nothing pending", 0, true],
  ["an older server's answer", undefined, undefined],
])("shows nothing with %s", (_name, pending, spent) => {
  const { container } = render(<TmdbBudgetNote pending={pending} spent={spent} text={statsBudgetText} />);
  expect(container).toBeEmptyDOMElement();
});
