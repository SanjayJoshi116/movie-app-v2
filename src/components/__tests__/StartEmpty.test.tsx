import { fireEvent, render, screen, waitFor, renderHook } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import { StartEmpty } from "../StartEmpty";
import { useTmdbConnected } from "../../hooks/useTmdbConnected";
import { getTMDBAuthStatus } from "../../api/userApi";

// teaching-empty-states: the shared empty state and the TMDB status check.

jest.mock("../../api/userApi", () => ({
  currentSessionGeneration: () => 1,
  isCurrentSession: () => true,
  getTMDBAuthStatus: jest.fn(),
}));
const mockStatus = getTMDBAuthStatus as jest.Mock;

afterEach(() => jest.clearAllMocks());

describe("StartEmpty", () => {
  it("renders the actions, the first as primary, and opens a route in the app", () => {
    const onImport = jest.fn();
    render(
      <TestRouter initialEntries={["/watched"]}>
        <Routes>
          <Route
            path="/watched"
            element={(
              <StartEmpty
                icon={null}
                description="Nothing yet."
                actions={[
                  { key: "browse", label: "Browse movies", href: "/movies" },
                  { key: "csv", label: "Import from CSV", onClick: onImport },
                ]}
                hint="A hint."
              />
            )}
          />
          <Route path="/movies" element={<p>Movies page</p>} />
        </Routes>
      </TestRouter>,
    );
    expect(screen.getByText("Nothing yet.")).toBeInTheDocument();
    expect(screen.getByText("A hint.")).toBeInTheDocument();
    const browse = screen.getByRole("link", { name: "Browse movies" });
    expect(browse).toHaveAttribute("href", "/movies");
    expect(browse).toHaveClass("ant-btn-primary");

    fireEvent.click(screen.getByRole("button", { name: "Import from CSV" }));
    expect(onImport).toHaveBeenCalled();

    fireEvent.click(browse);
    expect(screen.getByText("Movies page")).toBeInTheDocument();
  });
});

describe("useTmdbConnected", () => {
  it("asks nothing while disabled", () => {
    const { result } = renderHook(() => useTmdbConnected(false));
    expect(result.current).toBe(false);
    expect(mockStatus).not.toHaveBeenCalled();
  });

  it("is true only for a working connection", async () => {
    mockStatus.mockResolvedValue({ data: { connected: true, needsReconnect: false } });
    const { result } = renderHook(() => useTmdbConnected(true));
    await waitFor(() => expect(result.current).toBe(true));
    expect(mockStatus).toHaveBeenCalledTimes(1);
  });

  it("is false when the connection needs reconnecting", async () => {
    mockStatus.mockResolvedValue({ data: { connected: true, needsReconnect: true } });
    const { result } = renderHook(() => useTmdbConnected(true));
    await waitFor(() => expect(mockStatus).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it("is false when the status can't be read", async () => {
    mockStatus.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useTmdbConnected(true));
    await waitFor(() => expect(mockStatus).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });
});
