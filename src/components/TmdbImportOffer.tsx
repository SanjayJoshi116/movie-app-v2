import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { offersTmdbImport, withoutTmdbImportOffer } from "../utils/tmdbImportOffer";
// Not lazy: Edit Profile, in every signed-in page's nav, bundles it already.
import TmdbImportModal from "./TmdbImportModal";


/**
 * Opens the TMDB import once after a successful connect: the callback page
 * navigates with a flag in router state, which is consumed here (a replace
 * without it), so a reload or Back never offers it again. Declining is one
 * click; the import stays available in Edit Profile.
 */
export function TmdbImportOffer() {
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const offered = offersTmdbImport(location.state);

  useEffect(() => {
    if (!offered) return;
    setOpen(true);
    navigate(
      { pathname: location.pathname, search: location.search, hash: location.hash },
      { replace: true, state: withoutTmdbImportOffer(location.state) },
    );
    // Only the flag arriving matters; the rest is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offered]);

  if (!open) return null;
  return <TmdbImportModal open onClose={() => setOpen(false)} />;
}
