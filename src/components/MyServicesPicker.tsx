import { useMemo, useState } from "react";
import { Button, Form, Select, Typography } from "antd";
import { STORE_PROVIDER_IDS } from "../constants/providers";
import { LOGO_URL } from "../constants/ui";
import { useMyServices } from "../hooks/useMyServices";
import { useRegion } from "../hooks/useRegion";
import { useRegionProviders } from "../hooks/useRegionProviders";
import { useToast } from "../hooks/useToast";
import { SessionEndedError } from "../api/userApi";
import { getApiError } from "../utils/apiError";
import { regionName } from "../utils/region";
import { serviceLabel } from "../utils/serviceLabel";

/**
 * "My services" (my-services): the streaming services the user has, picked
 * from the ones TMDB lists for the region, movies and TV together. Each pick
 * or removal is saved at once and shows once the server accepted it. A saved
 * service the region doesn't have stays, marked.
 */
export function MyServicesPicker() {
  const region = useRegion();
  const { services, loading, error, retry, add, remove } = useMyServices();
  const { showSuccess, showError } = useToast();
  const { list: offered, failed: choicesFailed, retry: retryChoices } = useRegionProviders(region);
  const [pending, setPending] = useState(0);

  const options = useMemo(() => {
    const ids = new Set((offered ?? []).map((s) => s.providerId));
    // Saved ones the list below doesn't hold (a restored store included), so
    // each still shows its name and can be removed.
    const saved = services
      .filter((s) => !ids.has(s.providerId) || STORE_PROVIDER_IDS.has(s.providerId))
      .map((s) => ({
        value: s.providerId,
        // Marked only once the region's list is here: before that, nobody knows.
        label: offered && !ids.has(s.providerId) ? `${serviceLabel(s)} (not offered in ${regionName(region)})` : serviceLabel(s),
        logoPath: s.logoPath,
      }));
    return [
      ...saved,
      ...(offered ?? [])
        .filter((s) => !STORE_PROVIDER_IDS.has(s.providerId))
        .map((s) => ({ value: s.providerId, label: serviceLabel(s), logoPath: s.logoPath })),
    ];
  }, [offered, services, region]);

  const run = async (write: () => Promise<void>, done: string, failed: string) => {
    setPending((n) => n + 1);
    try {
      await write();
      showSuccess(done);
    } catch (err) {
      if (!(err instanceof SessionEndedError)) showError(getApiError(err, failed));
    } finally {
      setPending((n) => n - 1);
    }
  };

  const handleSelect = (providerId: number) => {
    const picked = offered?.find((s) => s.providerId === providerId);
    if (!picked) return;
    const label = serviceLabel(picked);
    void run(() => add(picked), `Added ${label} to your services`, `Failed to add ${label}.`);
  };

  const handleDeselect = (providerId: number) => {
    const saved = services.find((s) => s.providerId === providerId);
    if (!saved) return;
    const label = serviceLabel(saved);
    void run(() => remove(providerId), `Removed ${label} from your services`, `Failed to remove ${label}.`);
  };

  const problem = error != null
    ? { text: "Couldn't load your services.", retry }
    : choicesFailed
      ? { text: `Couldn't load the services for ${regionName(region)}.`, retry: retryChoices }
      : null;

  return (
    <Form.Item
      label="My services"
      htmlFor="profile-services"
      extra={problem ? (
        <Typography.Text type="secondary" role="alert">
          {problem.text}{" "}
          <Button type="link" size="small" style={{ padding: 0 }} onClick={problem.retry}>Retry</Button>
        </Typography.Text>
      ) : "Pick services you subscribe to, or that are free. They come first in Where to Watch and Mark as Watched, and you can filter Movies, TV and Anime by them."}
      style={{ marginBottom: 16 }}
    >
      <Select<number[]>
        id="profile-services"
        mode="multiple"
        // antd's virtual list gives its options aria-selected but no role (axe: aria-allowed-attr).
        virtual={false}
        showSearch
        optionFilterProp="label"
        // Saved services only: a pick shows here once the server accepted it.
        value={services.map((s) => s.providerId)}
        onSelect={(value) => handleSelect(value as unknown as number)}
        onDeselect={(value) => handleDeselect(value as unknown as number)}
        options={options}
        optionRender={(option) => (
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {option.data.logoPath && (
              <img src={`${LOGO_URL}${option.data.logoPath}`} alt="" loading="lazy" width={20} height={20} style={{ borderRadius: 4 }} />
            )}
            {option.label}
          </span>
        )}
        placeholder="Netflix, Prime Video…"
        loading={loading || pending > 0 || (offered === null && !choicesFailed)}
        disabled={loading || error != null}
        notFoundContent={offered ? (offered.length > 0 ? "No service by that name" : `TMDB lists no services for ${regionName(region)}`) : choicesFailed ? "Couldn't load the services" : "Loading…"}
        style={{ width: "100%" }}
      />
    </Form.Item>
  );
}
