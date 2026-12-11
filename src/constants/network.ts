/**
 * How long a request may go without an answer before it fails
 * (request-timeouts). A timed-out request has no response, so getApiError
 * shows CONNECTION_ERROR and its in-flight slot frees like any dropped
 * connection.
 *
 * Both must stay above what the server may legitimately take:
 * backend/userdata/tests/test_request_timeouts.py reads them from this file.
 */

/** Every request's default: above gunicorn's --timeout (30 s, docker-entrypoint.sh)
 *  by at least 10 s, and so above every endpoint's TMDB budget (the proxy's
 *  20 s is the longest). */
export const REQUEST_TIMEOUT_MS = 45_000;

/** Requests that are long by nature: bulk import and bulk remove batches
 *  (a 500-row, ~2 MB chunk on a small host), avatar uploads (5 MB on a slow
 *  uplink), clearing the library and deleting the account (many rows). */
export const LONG_REQUEST_TIMEOUT_MS = 180_000;
