import { Typography, Space, theme } from "antd";
import { CheckOutlined } from "@ant-design/icons";
import type { TMDBProvider, TMDBProviderRegion } from "../types";
import { regionOffers } from "../utils/regionOffers";
import { PROVIDER_SEARCH_URLS } from "../constants/providers";
import { LOGO_URL } from "../constants/ui";
import { safeHttpUrl } from "../utils/safeUrl";
import { pickRegion, regionName } from "../utils/region";
import { useRegion } from "../hooks/useRegion";
import { useMyServices } from "../hooks/useMyServices";
import { FONT_SIZE } from "../constants/typography";

interface WatchProvidersProps {
  providers: Record<string, TMDBProviderRegion>;
  title: string;
}

export function WatchProviders({ providers, title }: WatchProvidersProps) {
  const region = useRegion();
  const { token } = theme.useToken();
  // None while they load or when they can't: the section then reads as always (my-services).
  const { services } = useMyServices();
  const mine = new Set(services.map((s) => s.providerId));
  // The user's region, else the US (labelled); messages name the region.
  const picked = pickRegion(providers, region);
  const shown = picked.data;
  const sections = (shown ? regionOffers(shown) : [])
    .filter(({ list }) => list.length > 0)
    .map(({ heading, ownable, list }) => {
      const owned = ownable ? list.filter((p) => mine.has(p.provider_id)) : [];
      // The user's first, each group in TMDB's order.
      return { heading, owned: new Set(owned), list: [...owned, ...list.filter((p) => !owned.includes(p))] };
    });
  if (!shown || sections.length === 0) {
    return (
      <Typography.Text type="secondary">
        Not available to stream, rent or buy in your region ({regionName(region)}).
      </Typography.Text>
    );
  }

  // TMDB's `link` is third-party data: a link only with a web scheme.
  const getProviderUrl = (p: TMDBProvider): string | null =>
    PROVIDER_SEARCH_URLS[p.provider_id]?.(title) ?? safeHttpUrl(shown.link);

  const renderSection = ({ heading, owned, list }: (typeof sections)[number]) => (
    <div key={heading} style={{ marginBottom: 12 }}>
      <Typography.Text strong style={{ display: "block", marginBottom: 6 }}>{heading}</Typography.Text>
      <Space wrap>
        {list.map((p) => {
          const own = owned.has(p);
          const label = own ? `${p.provider_name} (your service)` : p.provider_name;
          const logo = (
            <span style={{ position: "relative", display: "block" }}>
              <img
                src={`${LOGO_URL}${p.logo_path}`}
                alt={label}
                style={{ width: 40, height: 40, borderRadius: 6, objectFit: "cover", display: "block" }}
              />
              {own && (
                <span
                  aria-hidden
                  style={{
                    position: "absolute", right: -5, bottom: -5, width: 18, height: 18, borderRadius: "50%",
                    display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10,
                    background: token.colorBgElevated, color: token.colorText, border: `1px solid ${token.colorText}`,
                  }}
                >
                  <CheckOutlined />
                </span>
              )}
            </span>
          );
          const href = getProviderUrl(p);
          return href ? (
            <a key={p.provider_id} href={href} target="_blank" rel="noopener noreferrer" title={`Watch on ${label}`}>
              {logo}
            </a>
          ) : (
            <span key={p.provider_id} title={label}>{logo}</span>
          );
        })}
      </Space>
    </div>
  );

  return (
    <>
      <Typography.Text type="secondary" style={{ display: "block", marginBottom: 8 }}>
        {picked.fallback
          ? `Showing United States availability: nothing listed for ${regionName(region)}.`
          : `Region: ${regionName(picked.code)}`}
      </Typography.Text>
      {sections.map(renderSection)}
      {sections.some(({ owned }) => owned.size > 0) && (
        <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption }}>
          <CheckOutlined aria-hidden /> Your services
        </Typography.Text>
      )}
    </>
  );
}
