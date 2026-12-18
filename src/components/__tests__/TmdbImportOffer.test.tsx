import { fireEvent, render, screen } from "@testing-library/react";
import { useLocation } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import { TmdbImportOffer } from "../TmdbImportOffer";
import { TMDB_IMPORT_OFFER_STATE, offersTmdbImport, withoutTmdbImportOffer } from "../../utils/tmdbImportOffer";

// tmdb-library-import: the import is offered once after a successful connect.

jest.mock("../TmdbImportModal", () => ({
  __esModule: true,
  default: ({ open, onClose }: { open: boolean; onClose: () => void }) =>
    open ? <button onClick={onClose}>import dialog</button> : null,
}));

function StateProbe() {
  return <output data-testid="state">{JSON.stringify(useLocation().state)}</output>;
}

function renderAt(state: unknown) {
  render(
    <TestRouter initialEntries={[{ pathname: "/movies", state }]}>
      <TmdbImportOffer />
      <StateProbe />
    </TestRouter>,
  );
}

it("opens the import when the connect flow arrives with the flag, and consumes it", async () => {
  renderAt({ ...TMDB_IMPORT_OFFER_STATE, isReturn: true });
  expect(await screen.findByRole("button", { name: "import dialog" })).toBeInTheDocument();
  // Consumed: a reload or Back to this entry doesn't offer it again; other state stays.
  expect(screen.getByTestId("state")).toHaveTextContent('{"isReturn":true}');
});

it("declining closes it and it stays closed", async () => {
  renderAt(TMDB_IMPORT_OFFER_STATE);
  fireEvent.click(await screen.findByRole("button", { name: "import dialog" }));
  expect(screen.queryByRole("button", { name: "import dialog" })).toBeNull();
  expect(screen.getByTestId("state")).toHaveTextContent("null");
});

it("offers nothing without the flag", () => {
  for (const state of [null, undefined, "offerTmdbImport", { offerTmdbImport: "true" }, { offerTmdbImport: 1 }, []]) {
    expect(offersTmdbImport(state)).toBe(false);
  }
  renderAt({ isReturn: true });
  expect(screen.queryByRole("button", { name: "import dialog" })).toBeNull();
});

it("removes only the flag from the state", () => {
  expect(withoutTmdbImportOffer({ offerTmdbImport: true })).toBeNull();
  expect(withoutTmdbImportOffer({ offerTmdbImport: true, from: "/x" })).toEqual({ from: "/x" });
  expect(withoutTmdbImportOffer(null)).toBeNull();
});
