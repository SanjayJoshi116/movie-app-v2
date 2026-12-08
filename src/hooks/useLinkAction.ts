import { useRef, useState } from "react";
import axios from "axios";
import { getApiError } from "../utils/apiError";

export type LinkActionState = "ask" | "done" | "invalid";

/**
 * One press of an emailed link's button (verify-email, undo-account-change):
 * the page acts only on the button, never on load, because mail scanners fetch
 * links. A 400 is the server's one answer for every link that can't be used
 * (`"invalid"`); anything else (rate limit, no connection, a server error)
 * shows `error` and leaves the button to retry.
 */
export function useLinkAction(action: () => Promise<unknown>, fallback: string, onDone?: () => void) {
  const [state, setState] = useState<LinkActionState>("ask");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // A second press lands before `loading` re-renders the button.
  const running = useRef(false);

  const run = async () => {
    if (running.current) return;
    running.current = true;
    setLoading(true);
    setError("");
    try {
      await action();
      setState("done");
      onDone?.();
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 400) setState("invalid");
      else setError(getApiError(err, fallback));
    } finally {
      running.current = false;
      setLoading(false);
    }
  };

  return { state, loading, error, run };
}
