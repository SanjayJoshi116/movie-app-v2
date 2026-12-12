import { act, fireEvent, render, screen } from "@testing-library/react";
import UpdateNotice, { CHECK_INTERVAL_MS, UPDATE_NOTICE_TEXT } from "../UpdateNotice";

const RUNNING = "/static/js/main.aaaa1111.js";
const page = (...scripts: string[]) =>
  `<!doctype html><html><head>${scripts.map((s) => `<script defer src="${s}"></script>`).join("")}</head><body><div id="root"></div></body></html>`;

let now: number;
let fetchMock: jest.Mock;
let visibility: DocumentVisibilityState;
let scriptEl: HTMLScriptElement;

function answer(html: string, ok = true) {
  fetchMock.mockResolvedValue({ ok, text: () => Promise.resolve(html) });
}

async function comeBack() {
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  now = 1_000_000;
  jest.spyOn(Date, "now").mockImplementation(() => now);
  fetchMock = jest.fn();
  (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
  scriptEl = document.createElement("script");
  scriptEl.setAttribute("src", RUNNING);
  document.head.appendChild(scriptEl);
});

afterEach(() => {
  scriptEl.remove();
});

test("no check before the tab has been open 10 minutes", async () => {
  answer(page("/static/js/main.bbbb2222.js"));
  render(<UpdateNotice />);
  now += CHECK_INTERVAL_MS - 1;
  await comeBack();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(screen.queryByText(UPDATE_NOTICE_TEXT)).not.toBeInTheDocument();
});

test("the same script set shows nothing", async () => {
  answer(page(RUNNING));
  render(<UpdateNotice />);
  now += CHECK_INTERVAL_MS;
  await comeBack();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith("/", expect.objectContaining({ cache: "no-store" }));
  expect(screen.queryByText(UPDATE_NOTICE_TEXT)).not.toBeInTheDocument();
});

test("a page chunk still loading at mount is not taken for a new version", async () => {
  // webpack's own chunk script, in the document while the first page loads.
  const chunk = document.createElement("script");
  chunk.setAttribute("src", "/static/js/42.cccc3333.chunk.js");
  chunk.setAttribute("data-webpack", "cinedb:chunk-42");
  document.head.appendChild(chunk);
  try {
    answer(page(RUNNING));
    render(<UpdateNotice />);
    now += CHECK_INTERVAL_MS;
    await comeBack();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(UPDATE_NOTICE_TEXT)).not.toBeInTheDocument();
  } finally {
    chunk.remove();
  }
});

test("a different script set shows the notice in a live region; Reload reloads", async () => {
  const reload = jest.fn();
  const realLocation = window.location;
  Object.defineProperty(window, "location", { configurable: true, value: { ...realLocation, reload } });
  try {
    answer(page("/static/js/main.bbbb2222.js"));
    render(<UpdateNotice />);
    now += CHECK_INTERVAL_MS;
    await comeBack();
    expect(screen.getByText(UPDATE_NOTICE_TEXT)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(reload).toHaveBeenCalledTimes(1);
  } finally {
    Object.defineProperty(window, "location", { configurable: true, value: realLocation });
  }
});

test("Later hides it while the same new set is served, and a different one shows it again", async () => {
  answer(page("/static/js/main.bbbb2222.js"));
  render(<UpdateNotice />);
  now += CHECK_INTERVAL_MS;
  await comeBack();
  fireEvent.click(screen.getByRole("button", { name: "Later" }));
  expect(screen.queryByText(UPDATE_NOTICE_TEXT)).not.toBeInTheDocument();

  now += CHECK_INTERVAL_MS;
  await comeBack();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(UPDATE_NOTICE_TEXT)).not.toBeInTheDocument();

  answer(page("/static/js/main.cccc3333.js"));
  now += CHECK_INTERVAL_MS;
  await comeBack();
  expect(screen.getByText(UPDATE_NOTICE_TEXT)).toBeInTheDocument();
});

test("checks at most every 10 minutes", async () => {
  answer(page(RUNNING));
  render(<UpdateNotice />);
  now += CHECK_INTERVAL_MS;
  await comeBack();
  now += CHECK_INTERVAL_MS - 1;
  await comeBack();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("a failed request, an error answer or a page without scripts shows nothing", async () => {
  render(<UpdateNotice />);
  fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
  now += CHECK_INTERVAL_MS;
  await comeBack();
  answer(page("/static/js/main.bbbb2222.js"), false);
  now += CHECK_INTERVAL_MS;
  await comeBack();
  answer("<html><body>502 Bad Gateway</body></html>");
  now += CHECK_INTERVAL_MS;
  await comeBack();
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(screen.queryByText(UPDATE_NOTICE_TEXT)).not.toBeInTheDocument();
});

test("never checks while the tab is hidden", async () => {
  answer(page("/static/js/main.bbbb2222.js"));
  render(<UpdateNotice />);
  now += CHECK_INTERVAL_MS;
  visibility = "hidden";
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
    await Promise.resolve();
  });
  expect(fetchMock).not.toHaveBeenCalled();

  visibility = "visible";
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(screen.getByText(UPDATE_NOTICE_TEXT)).toBeInTheDocument();
});
