import { lazy, StrictMode, Suspense, useEffect, useState } from "react";
import { act, render, screen } from "@testing-library/react";
import { Route, Routes, useLocation, useNavigate, useParams } from "react-router";
import { TestRouter } from "../../testUtils/TestRouter";
import RouteAnnouncer, { ANNOUNCE_SETTLE_MS, REANNOUNCE_GAP_MS } from "../RouteAnnouncer";
import { usePageTitle } from "../../hooks/usePageTitle";

// accessibility spec: each page has its own title, and in-app navigation is
// announced politely without moving focus: the new page's settled title,
// never the previous page's or a placeholder, and never the first load.

function Page({ name, loading }: { name?: string; loading?: boolean }) {
  usePageTitle(name, { loading });
  return null;
}

let go: (path: string) => void;
function Nav() {
  const navigate = useNavigate();
  go = navigate;
  return null;
}

const NAMES: Record<string, string> = { "1": "Dune", "2": "Arrival", "3": "Dune" };

function Detail() {
  // A detail page names itself once its fetch lands (300 ms; /movie/9 fails,
  // /movie/slow takes 3 s), resetting to loading when its id changes.
  const { id = "" } = useParams();
  const [state, setState] = useState<{ name: string; loading: boolean }>({ name: "Movie", loading: true });
  useEffect(() => {
    setState({ name: "Movie", loading: true });
    const t = setTimeout(
      () => setState(id === "9" ? { name: "Movie", loading: false } : { name: NAMES[id] ?? "Blade Runner", loading: false }),
      id === "slow" ? 3000 : 300,
    );
    return () => clearTimeout(t);
  }, [id]);
  return <Page name={state.name} loading={state.loading} />;
}

function Retitling() {
  // Reports a loading flip 50 ms after its name: a title event inside the
  // re-announce gap.
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLoading(true), ANNOUNCE_SETTLE_MS + 50);
    const u = setTimeout(() => setLoading(false), ANNOUNCE_SETTLE_MS + 60);
    return () => { clearTimeout(t); clearTimeout(u); };
  }, []);
  return <Page name="Dune" loading={loading} />;
}

// A lazy route whose code takes 2.5 s to arrive (only /stats loads it).
const Stats = lazy(() => new Promise<{ default: () => JSX.Element }>((resolve) => {
  setTimeout(() => resolve({ default: () => <Page name="Stats" /> }), 2500);
}));

function Shell() {
  // As App.tsx: <Suspense> keyed on the path around the routes, so the
  // previous page unmounts while the next one's code loads.
  const location = useLocation();
  return (
    <Suspense key={location.pathname} fallback={<div />}>
      <Routes location={location}>
        <Route path="/watchlist" element={<Page name="Watchlist" />} />
        <Route path="/lists" element={<Page name="My Lists" />} />
        <Route path="/stats" element={<Stats />} />
        <Route path="/movie/:id" element={<Detail />} />
        <Route path="/retitle" element={<Retitling />} />
      </Routes>
    </Suspense>
  );
}

function renderApp(initial = "/watchlist", strict = false) {
  const tree = (
    <TestRouter initialEntries={[initial]}>
      <Nav />
      <button type="button">Stay</button>
      <RouteAnnouncer />
      <Shell />
    </TestRouter>
  );
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
}

const status = () => screen.getByTestId("route-announcer");
// One step per timer: a state update inside act() renders only when it ends,
// so a timer the re-render schedules can't fire in the same advance.
const advance = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it("sets the tab title per page", () => {
  renderApp();
  expect(document.title).toBe("Watchlist · CINE DB");
  act(() => go("/lists"));
  expect(document.title).toBe("My Lists · CINE DB");
});

it("doesn't announce the first page, announces a navigation once the title settles", () => {
  renderApp();
  advance(ANNOUNCE_SETTLE_MS * 2);
  expect(status()).toHaveTextContent("");
  act(() => go("/lists"));
  advance(ANNOUNCE_SETTLE_MS);
  expect(screen.getByRole("status")).toHaveTextContent("My Lists · CINE DB");
});

it("doesn't announce the first page under StrictMode's effect replay", () => {
  renderApp("/watchlist", true);
  advance(ANNOUNCE_SETTLE_MS * 2);
  expect(status()).toHaveTextContent("");
  act(() => go("/lists"));
  advance(ANNOUNCE_SETTLE_MS);
  expect(status()).toHaveTextContent("My Lists · CINE DB");
});

it("announces a detail page's loaded name, not its placeholder", () => {
  renderApp();
  act(() => go("/movie/1"));
  advance(300);
  advance(ANNOUNCE_SETTLE_MS);
  expect(screen.getByRole("status")).toHaveTextContent("Dune · CINE DB");
});

it("waits for a slow detail page's name instead of announcing the placeholder", () => {
  renderApp();
  act(() => go("/movie/slow"));
  advance(2500);
  expect(status()).toHaveTextContent("");
  advance(500);
  advance(ANNOUNCE_SETTLE_MS);
  expect(status()).toHaveTextContent("Blade Runner · CINE DB");
});

it("announces the generic title once a detail load fails", () => {
  renderApp();
  act(() => go("/movie/9"));
  advance(300);
  advance(ANNOUNCE_SETTLE_MS);
  expect(status()).toHaveTextContent("Movie · CINE DB");
});

// Backlog 97: real code splitting. A Suspense boundary outside the keyed
// routes would hide the previous page but keep it mounted, so its title would
// stay on the tab and be read out under the new address.
it("doesn't announce or keep the previous page's title while the next one's code loads", async () => {
  renderApp();
  act(() => go("/stats"));
  expect(document.title).toBe("CINE DB");
  advance(ANNOUNCE_SETTLE_MS * 2);
  expect(status()).toHaveTextContent("");
  // The code lands; React retries the render once the promise settles.
  await act(async () => { jest.advanceTimersByTime(500); await Promise.resolve(); });
  expect(document.title).toBe("Stats · CINE DB");
  advance(ANNOUNCE_SETTLE_MS);
  expect(status()).toHaveTextContent("Stats · CINE DB");
});

it("doesn't announce the old name when only the id changes", () => {
  renderApp();
  act(() => go("/movie/1"));
  advance(300);
  advance(ANNOUNCE_SETTLE_MS);
  expect(status()).toHaveTextContent("Dune · CINE DB");
  act(() => go("/movie/2"));
  advance(300);
  advance(ANNOUNCE_SETTLE_MS);
  expect(status()).toHaveTextContent("Arrival · CINE DB");
});

it("announces going back to a page visited before", () => {
  renderApp();
  act(() => go("/lists"));
  advance(ANNOUNCE_SETTLE_MS);
  act(() => go("/watchlist"));
  advance(ANNOUNCE_SETTLE_MS);
  expect(status()).toHaveTextContent("Watchlist · CINE DB");
});

it("leaves focus alone", () => {
  renderApp();
  const stay = screen.getByRole("button", { name: "Stay" });
  act(() => stay.focus());
  act(() => go("/lists"));
  advance(ANNOUNCE_SETTLE_MS);
  expect(stay).toHaveFocus();
});

// fix-components-sweep-f4: an unchanged live region isn't announced.
it("announces a page whose title equals the previous one", () => {
  renderApp();
  act(() => go("/movie/1"));
  advance(300);
  advance(ANNOUNCE_SETTLE_MS);
  expect(status()).toHaveTextContent("Dune · CINE DB");
  act(() => go("/movie/3")); // another film with the same name
  advance(300);
  advance(ANNOUNCE_SETTLE_MS);
  expect(status()).toHaveTextContent(""); // cleared, so the refill is a change
  advance(REANNOUNCE_GAP_MS);
  expect(status().textContent).toBe("Dune · CINE DB");
});

it("still refills a repeated title when the page reports a title event in the gap", () => {
  renderApp();
  act(() => go("/movie/1"));
  advance(300);
  advance(ANNOUNCE_SETTLE_MS);
  expect(status()).toHaveTextContent("Dune · CINE DB");
  act(() => go("/retitle"));
  advance(ANNOUNCE_SETTLE_MS); // its name is in at once
  expect(status().textContent).toBe(""); // cleared for the refill
  advance(50); // loading flips inside the gap
  advance(10);
  advance(REANNOUNCE_GAP_MS);
  expect(status().textContent).toBe("Dune · CINE DB");
});
