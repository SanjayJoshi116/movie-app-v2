import { Component, Suspense, type ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import {
  CHUNK_RELOAD_KEY, CHUNK_RELOAD_WINDOW_MS, isChunkLoadError, lazyPage, shouldReloadForChunkError,
} from "../lazyPage";

const chunkError = () => Object.assign(new Error("Loading chunk 42 failed."), { name: "ChunkLoadError" });

let reload: jest.Mock;
const realLocation = window.location;

beforeEach(() => {
  sessionStorage.clear();
  reload = jest.fn();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...realLocation, reload },
  });
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  Object.defineProperty(window, "location", { configurable: true, value: realLocation });
});

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <p>page error</p> : this.props.children;
  }
}

function renderPage(loader: () => Promise<{ default: () => JSX.Element }>) {
  const Page = lazyPage(loader);
  render(
    <Boundary>
      <Suspense fallback={<p>loading</p>}>
        <Page />
      </Suspense>
    </Boundary>,
  );
}

describe("isChunkLoadError", () => {
  test("matches webpack's chunk errors only", () => {
    expect(isChunkLoadError(chunkError())).toBe(true);
    expect(isChunkLoadError(new Error("Loading CSS chunk 7 failed."))).toBe(true);
    expect(isChunkLoadError(new Error("Loading chunk 7 failed."))).toBe(true);
    expect(isChunkLoadError(new TypeError("x is undefined"))).toBe(false);
    expect(isChunkLoadError("Loading chunk")).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
});

describe("shouldReloadForChunkError", () => {
  test("reloads once and writes the marker", () => {
    expect(shouldReloadForChunkError(chunkError(), 1_000_000)).toBe(true);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe("1000000");
  });

  test("a second chunk error within the window shows the error", () => {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, "1000000");
    expect(shouldReloadForChunkError(chunkError(), 1_000_000 + CHUNK_RELOAD_WINDOW_MS - 1)).toBe(false);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe("1000000");
  });

  test("an older marker reloads again", () => {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, "1000000");
    const later = 1_000_000 + CHUNK_RELOAD_WINDOW_MS;
    expect(shouldReloadForChunkError(chunkError(), later)).toBe(true);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe(String(later));
  });

  test("a non-chunk error never reloads", () => {
    expect(shouldReloadForChunkError(new Error("boom"), 1_000_000)).toBe(false);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull();
  });
});

describe("lazyPage", () => {
  test("a chunk error reloads the tab and renders nothing meanwhile", async () => {
    renderPage(() => Promise.reject(chunkError()));
    await new Promise((r) => setTimeout(r, 0));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).not.toBeNull();
    expect(screen.getByText("loading")).toBeInTheDocument();
    expect(screen.queryByText("page error")).not.toBeInTheDocument();
  });

  test("a second chunk error within 60 s reaches the boundary without a reload", async () => {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
    renderPage(() => Promise.reject(chunkError()));
    expect(await screen.findByText("page error")).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });

  test("a non-chunk error reaches the boundary without a reload", async () => {
    renderPage(() => Promise.reject(new Error("boom")));
    expect(await screen.findByText("page error")).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull();
  });

  test("a successful load renders the page and leaves the marker alone", async () => {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, "123");
    renderPage(() => Promise.resolve({ default: () => <p>the page</p> }));
    expect(await screen.findByText("the page")).toBeInTheDocument();
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe("123");
  });
});
