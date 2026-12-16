import { act, fireEvent, renderHook, screen } from "@testing-library/react";
import { App } from "antd";
import { ReactNode } from "react";
import { useToast } from "../useToast";

const wrapper = ({ children }: { children: ReactNode }) => <App>{children}</App>;

describe("useToast", () => {
  it("shows one message when the same text is reported twice (deduped double-click)", async () => {
    const { result } = renderHook(() => useToast(), { wrapper });
    act(() => {
      result.current.showSuccess("Added to watchlist");
      result.current.showSuccess("Added to watchlist");
    });
    expect(await screen.findAllByText("Added to watchlist")).toHaveLength(1);
  });

  it("keeps the Undo of two titles that share a name, and each undoes its own", async () => {
    const { result } = renderHook(() => useToast(), { wrapper });
    const undoMovie = jest.fn();
    const undoShow = jest.fn();
    act(() => {
      result.current.showUndo("Removed from watched: Fargo", "movie-275", undoMovie);
      result.current.showUndo("Removed from watched: Fargo", "tv-60622", undoShow);
      result.current.showUndo("Removed from watched: Fargo", "tv-60622", undoShow); // a deduped double-click
    });
    const buttons = await screen.findAllByRole("button", { name: "Undo" });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[0]!);
    expect(undoMovie).toHaveBeenCalledTimes(1);
    expect(undoShow).not.toHaveBeenCalled();
  });

  it("still shows different messages side by side", async () => {
    const { result } = renderHook(() => useToast(), { wrapper });
    act(() => {
      result.current.showSuccess("Added to watchlist");
      result.current.showError("Failed to update follow status.");
    });
    expect(await screen.findByText("Added to watchlist")).toBeInTheDocument();
    expect(await screen.findByText("Failed to update follow status.")).toBeInTheDocument();
  });
});
