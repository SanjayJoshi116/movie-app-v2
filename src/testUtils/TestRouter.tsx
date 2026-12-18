import { MemoryRouter, type MemoryRouterProps } from "react-router";

/** A test's router: MemoryRouter with the app's navigation timing (see the
 *  BrowserRouter in src/index.tsx). Lint bars a bare MemoryRouter in tests. */
export function TestRouter(props: Omit<MemoryRouterProps, "useTransitions">) {
  return <MemoryRouter {...props} useTransitions={false} />;
}
