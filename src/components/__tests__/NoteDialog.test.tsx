import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NoteDialog } from "../NoteDialog";
import { NOTE_MAX_LENGTH } from "../../constants/limits";
import { EntryGoneError } from "../../utils/entryGone";

// item-notes: adding, changing and removing a note.

jest.setTimeout(20_000);

const mockToast = { showError: jest.fn(), showSuccess: jest.fn(), showInfo: jest.fn(), showUndo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

function renderDialog(props: Partial<Parameters<typeof NoteDialog>[0]> = {}) {
  const onSave = jest.fn().mockResolvedValue(undefined);
  const onClose = jest.fn();
  const utils = render(<NoteDialog open label="Dune" note="" onSave={onSave} onClose={onClose} {...props} />);
  return { ...utils, onSave, onClose };
}

const field = () => screen.getByRole("textbox", { name: "Note for Dune" });

it("saves the trimmed note and closes", async () => {
  const { onSave, onClose } = renderDialog();
  fireEvent.change(field(), { target: { value: "  the 2021 one  " } });
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));
  await waitFor(() => expect(onSave).toHaveBeenCalledWith("the 2021 one"));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(mockToast.showSuccess).toHaveBeenCalledWith("Note saved for Dune");
});

it("removes a note emptied by the user", async () => {
  const { onSave } = renderDialog({ note: "old" });
  expect(field()).toHaveValue("old");
  fireEvent.change(field(), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Remove note" }));
  await waitFor(() => expect(onSave).toHaveBeenCalledWith(""));
  expect(mockToast.showSuccess).toHaveBeenCalledWith("Note removed from Dune");
});

it("keeps the dialog open with the typed note when the save fails", async () => {
  const onSave = jest.fn().mockRejectedValue(new Error("down"));
  const { onClose } = renderDialog({ onSave });
  fireEvent.change(field(), { target: { value: "watch with dad" } });
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalled());
  expect(onClose).not.toHaveBeenCalled();
  expect(field()).toHaveValue("watch with dad");
});

it("says the title is gone, never saved, when it was removed meanwhile", async () => {
  const onSave = jest.fn().mockRejectedValue(new EntryGoneError("watchlist"));
  const { onClose } = renderDialog({ onSave });
  fireEvent.change(field(), { target: { value: "watch with dad" } });
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalledWith("Dune is no longer on your watchlist."));
  expect(mockToast.showSuccess).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(field()).toHaveValue("watch with dad");
});

it("can't take more than the limit", () => {
  renderDialog();
  expect(field()).toHaveAttribute("maxlength", String(NOTE_MAX_LENGTH));
});

it("closes without a write when nothing changed", async () => {
  const { onSave, onClose } = renderDialog({ note: "same" });
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(onSave).not.toHaveBeenCalled();
});

it("starts from the saved note on each opening", () => {
  const { rerender } = renderDialog({ note: "first" });
  fireEvent.change(field(), { target: { value: "typed, not saved" } });
  const props = { label: "Dune", onSave: jest.fn(), onClose: jest.fn() };
  rerender(<NoteDialog open={false} note="first" {...props} />);
  rerender(<NoteDialog open note="first" {...props} />);
  expect(field()).toHaveValue("first");
});
