/** Loaded without a failure, and none saved: nothing to filter by (my-services).
 *  Here, not in useMyServices.ts, which tests mock whole. */
export const savedNone = ({ services, loading, error }: { services: readonly unknown[]; loading: boolean; error: unknown }) =>
  !loading && error == null && services.length === 0;
