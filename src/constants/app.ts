/**
 * The app's version, baked in at build time (`crash-screen-actions`):
 * `Dockerfile.frontend` and CI's build set `REACT_APP_VERSION` from
 * `package.json`. A build that doesn't set it (`npm run dev`) says `dev`.
 */
export const APP_VERSION = process.env.REACT_APP_VERSION?.trim() || "dev";
