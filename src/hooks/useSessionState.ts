import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { pickKey } from "../utils/queryParams";

/**
 * State kept in sessionStorage for the tab session (a page's search, sort and
 * filters). `read` turns the saved text, null when there is none, into a valid
 * value: a key may hold an older build's value or a hand edit. `write` turns a
 * value into text; null removes the key.
 */
export function useSessionState<T>(
  key: string, read: (raw: string | null) => T, write: (value: T) => string | null,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => read(sessionStorage.getItem(key)));
  const text = write(value);
  useEffect(() => {
    if (text === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, text);
  }, [key, text]);
  return [value, setValue];
}

const asIs = (value: string) => value;

/** A text kept for the tab session, "" at first. */
export const useSessionText = (key: string) => useSessionState<string>(key, (raw) => raw ?? "", asIs);

/** A switch kept for the tab session, off at first. */
export const useSessionFlag = (key: string) =>
  useSessionState<boolean>(key, (raw) => raw === "1", (on) => (on ? "1" : "0"));

/** One of `allowed`, kept for the tab session. */
export const useSessionChoice = <T extends string>(key: string, allowed: readonly T[], fallback: T) =>
  useSessionState<T>(key, (raw) => pickKey(raw, allowed, fallback), asIs);
