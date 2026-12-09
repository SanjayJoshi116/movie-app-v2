import { render, screen } from "@testing-library/react";
import { SelectButton } from "../LibrarySelectTools";

// antd icons carry an aria-label ("check"), which would make the button's
// name "check Select"; the icon is decorative, so it's hidden.
test("the Select button is named by its text alone", () => {
  render(<SelectButton onClick={() => {}} />);
  expect(screen.getByRole("button", { name: "Select" })).toBeInTheDocument();
});
