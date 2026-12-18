import { act, renderHook } from "@testing-library/react";
import { useSessionChoice, useSessionFlag, useSessionState, useSessionText } from "../useSessionState";

beforeEach(() => sessionStorage.clear());

it("keeps a text, a switch and a choice for the tab session", () => {
  const kept = {
    text: renderHook(() => useSessionText("t")),
    flag: renderHook(() => useSessionFlag("f")),
    choice: renderHook(() => useSessionChoice("c", ["all", "movie"], "all")),
  };
  expect([kept.text.result.current[0], kept.flag.result.current[0], kept.choice.result.current[0]]).toEqual(["", false, "all"]);
  act(() => { kept.text.result.current[1]("dune"); kept.flag.result.current[1](true); kept.choice.result.current[1]("movie"); });
  expect(["t", "f", "c"].map((k) => sessionStorage.getItem(k))).toEqual(["dune", "1", "movie"]);
  expect(renderHook(() => useSessionFlag("f")).result.current[0]).toBe(true);
});

it("reads a value it doesn't offer as the fallback", () => {
  sessionStorage.setItem("c", "bogus");
  expect(renderHook(() => useSessionChoice("c", ["all", "movie"], "all")).result.current[0]).toBe("all");
});

it("removes the key for null", () => {
  sessionStorage.setItem("s", "title");
  const { result } = renderHook(() => useSessionState<string | null>("s", (raw) => raw, (v) => v));
  expect(result.current[0]).toBe("title");
  act(() => result.current[1](null));
  expect(sessionStorage.getItem("s")).toBeNull();
});
