import { Empty, theme } from "antd";
import { FilterOutlined, InboxOutlined } from "@ant-design/icons";
import type { MediaType, TMDBTVSummary } from "../types";
import MediaCard from "./MediaCard";
import { toMediaSummary } from "../utils/mediaSummary";
import MediaGrid from "./MediaGrid";

interface Props {
  tvShows: TMDBTVSummary[];
  onKnowMore: (id: number, type: MediaType) => void;
  hasFilters?: boolean;
}

const TVShows = ({ tvShows, onKnowMore, hasFilters }: Props) => {
  const { token } = theme.useToken();
  if (tvShows.length === 0) {
    let icon = <InboxOutlined style={{ fontSize: 48, color: token.colorTextTertiary }} />;
    let description = "No TV shows found.";

    if (hasFilters) {
      icon = <FilterOutlined style={{ fontSize: 48, color: token.colorTextTertiary }} />;
      description = "No TV shows match your filters. Try adjusting them.";
    }

    return (
      <Empty
        image={icon}
        description={description}
        style={{ padding: "48px 0" }}
      />
    );
  }

  return (
    <section aria-label="TV show results">
      <MediaGrid
        items={tvShows}
        keyFn={(tvShow) => String(tvShow.id)}
        renderCard={(tvShow) => <MediaCard {...toMediaSummary(tvShow, "tv")} onKnowMore={onKnowMore} />}
      />
    </section>
  );
};

export default TVShows;
