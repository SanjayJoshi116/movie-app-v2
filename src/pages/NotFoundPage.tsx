import { LinkButton } from "../components/LinkButton";
import { LoadError } from "../components/LoadError";
import { usePageTitle, NOT_FOUND_PAGE_TITLE } from "../hooks/usePageTitle";

/** Unknown paths: say so (keeping the typed address) instead of silently redirecting. */
export default function NotFoundPage() {
  usePageTitle(NOT_FOUND_PAGE_TITLE);
  return (
    <div style={{ textAlign: "center" }}>
      <LoadError notFound title="Page not found" subTitle="There's nothing at this address." />
      <LinkButton type="primary" to="/movies">
        Go to Movies
      </LinkButton>
    </div>
  );
}
