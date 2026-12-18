import { Select, Space, Switch, Typography } from "antd";
import { FONT_SIZE } from "../../constants/typography";
import type { useTonightFilters } from "../../hooks/useTonightFilters";
import { LENGTH_OPTIONS } from "../../utils/tonightFilters";

interface Props {
  filters: ReturnType<typeof useTonightFilters>;
  genres: string[];
  /** After any choice changes (back to page 1). */
  onChange: () => void;
}

/** The Watchlist's length, genre and "On my services" controls (tonight-filters), for the FilterBar's `extra`. */
export function TonightFilterControls({ filters, genres, onChange }: Props) {
  // Says why the list is short while titles are still being looked up.
  const genreNote = filters.lookupFailed ? "Couldn't look up more genres" : filters.lookingUp ? "Looking up genres…" : null;
  return (
    <Space wrap>
      <Select
        aria-label="Length"
        value={filters.length}
        onChange={(v) => { filters.setLength(v); onChange(); }}
        style={{ width: "100%", maxWidth: 150 }}
        options={LENGTH_OPTIONS}
      />
      <Select
        aria-label="Genre"
        value={filters.genre}
        onChange={(v) => { filters.setGenre(v); onChange(); }}
        onOpenChange={(open) => { if (open) filters.askGenres(); }}
        style={{ width: "100%", maxWidth: 170 }}
        popupMatchSelectWidth={false}
        options={[
          { label: "Any genre", value: "" },
          ...genres.map((name) => ({ label: name, value: name })),
          ...(genreNote ? [{ label: genreNote, value: "lookup-note", disabled: true }] : []),
        ]}
      />
      <Space size={8} wrap>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Switch
            size="small"
            checked={filters.onServices}
            disabled={filters.noServices}
            loading={filters.servicesLoading}
            aria-describedby={filters.noServices ? "watchlist-services-hint" : undefined}
            onChange={(on) => { filters.setOnServices(on); onChange(); }}
          />
          <Typography.Text>On my services</Typography.Text>
        </label>
        {filters.noServices && (
          <Typography.Text id="watchlist-services-hint" type="secondary" style={{ fontSize: FONT_SIZE.caption }}>
            Add the services you have in Edit Profile, under Data & TMDB.
          </Typography.Text>
        )}
      </Space>
    </Space>
  );
}
