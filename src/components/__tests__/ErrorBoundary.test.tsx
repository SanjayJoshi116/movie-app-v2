import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Route, Routes, useLocation, useNavigate, type NavigateFunction } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import ErrorBoundary from "../ErrorBoundary";
import { expectNoAxeViolations } from "../../testUtils/axe";

// crash-screen-actions: a page's error screen offers Go back, Copy details
// and Refresh; the root boundary (no router) keeps Refresh only.

jest.setTimeout(30_000);

const mockShowSuccess = jest.fn();
jest.mock("../../hooks/useToast", () => ({
  useToast: () => ({ showSuccess: mockShowSuccess, showError: jest.fn(), showInfo: jest.fn(), showUndo: jest.fn() }),
}));

function Boom(): JSX.Element {
  throw new Error("render failed at /x?token=secret");
}

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function renderRoute(path: string, state?: unknown, pattern = "/reset-password/:uid/:token") {
  return render(
    <TestRouter initialEntries={[{ pathname: path, state }]}>
      <Routes>
        <Route path={pattern} element={<ErrorBoundary><Boom /></ErrorBoundary>} />
        <Route path="*" element={<Where />} />
      </Routes>
    </TestRouter>,
  );
}

let writeText: jest.Mock;
const realClipboard = navigator.clipboard;
const realSecure = window.isSecureContext;

beforeEach(() => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  Object.defineProperty(window, "isSecureContext", { configurable: true, value: true });
});

afterEach(() => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: realClipboard });
  Object.defineProperty(window, "isSecureContext", { configurable: true, value: realSecure });
});

test("a crashed page offers Go back, Copy details and Refresh", () => {
  renderRoute("/reset-password/abc/def");
  expect(screen.getByText("Something went wrong")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Go back" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Copy details" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
});

test("Go back opens the page the user came from", () => {
  renderRoute("/reset-password/abc/def", { from: "/watchlist" });
  fireEvent.click(screen.getByRole("button", { name: "Go back" }));
  expect(screen.getByTestId("where")).toHaveTextContent("/watchlist");
});

test("Go back opens Home when there is nothing to go back to", () => {
  renderRoute("/reset-password/abc/def");
  fireEvent.click(screen.getByRole("button", { name: "Go back" }));
  expect(screen.getByTestId("where")).toHaveTextContent("/home");
});

test("Copy details writes the report, with no address values", async () => {
  renderRoute("/reset-password/abc/def");
  fireEvent.click(screen.getByRole("button", { name: "Copy details" }));
  await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
  const text = writeText.mock.calls[0][0] as string;
  expect(text).toContain("Route: /reset-password/:uid/:token");
  expect(text).toContain("Error: Error: render failed at /x?…");
  expect(text).not.toContain("abc");
  expect(text).not.toContain("secret");
  expect(mockShowSuccess).toHaveBeenCalledWith("Details copied");
});

test("a refused clipboard shows the report as selectable text", async () => {
  writeText.mockRejectedValue(new Error("denied"));
  renderRoute("/reset-password/abc/def");
  fireEvent.click(screen.getByRole("button", { name: "Copy details" }));
  const area = await screen.findByLabelText("Error details");
  expect(area).toHaveAttribute("readonly");
  expect((area as HTMLTextAreaElement).value).toContain("Route: /reset-password/:uid/:token");
  expect(mockShowSuccess).not.toHaveBeenCalled();
});

test("no clipboard at all shows the text too", async () => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  renderRoute("/reset-password/abc/def");
  fireEvent.click(screen.getByRole("button", { name: "Copy details" }));
  expect(await screen.findByLabelText("Error details")).toBeInTheDocument();
});

test("a crash on /home with nowhere to go back hides Go back", () => {
  renderRoute("/home", undefined, "/home");
  expect(screen.getByText("Something went wrong")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Go back" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Copy details" })).toBeInTheDocument();
});

test("Go back is hidden when it would come back to this same page", () => {
  renderRoute("/reset-password/abc/def", { from: "/reset-password/abc/def" });
  expect(screen.queryByRole("button", { name: "Go back" })).not.toBeInTheDocument();
});

test("a navigation that keeps the pathname clears the error screen", () => {
  let go: NavigateFunction = () => {};
  function Nav() {
    go = useNavigate();
    return null;
  }
  function FailsOnB() {
    if (useLocation().search === "?q=b") throw new Error("bad query");
    return <p>search page</p>;
  }
  render(
    <TestRouter initialEntries={["/search?q=b"]}>
      <Nav />
      <Routes>
        <Route path="/search" element={<ErrorBoundary><FailsOnB /></ErrorBoundary>} />
      </Routes>
    </TestRouter>,
  );
  expect(screen.getByText("Something went wrong")).toBeInTheDocument();
  act(() => go("/search?q=a"));
  expect(screen.getByText("search page")).toBeInTheDocument();
  expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
});

test("the root boundary renders without a router, Refresh only", () => {
  render(<ErrorBoundary><Boom /></ErrorBoundary>);
  expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Go back" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Copy details" })).not.toBeInTheDocument();
});

test("the error screen, report shown, has no axe violations", async () => {
  writeText.mockRejectedValue(new Error("denied"));
  const { container } = renderRoute("/reset-password/abc/def");
  fireEvent.click(screen.getByRole("button", { name: "Copy details" }));
  await screen.findByLabelText("Error details");
  await expectNoAxeViolations(container);
});
