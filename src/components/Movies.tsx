import { Empty, theme } from "antd";
import { FilterOutlined, InboxOutlined } from "@ant-design/icons";
import MediaCard from "./MediaCard";
import { toMediaSummary } from "../utils/mediaSummary";
import MediaGrid from "./MediaGrid";
import type { MediaType, TMDBMovieSummary } from "../types";

interface Props {
  movies: TMDBMovieSummary[];
  onKnowMore: (id: number, type: MediaType) => void;
  hasFilters?: boolean;
}

function Movies({ movies, onKnowMore, hasFilters }: Props) {
  const { token } = theme.useToken();

  if (movies.length === 0) {
    let icon = <InboxOutlined style={{ fontSize: 48, color: token.colorTextTertiary }} />;
    let description = "No movies found.";

    if (hasFilters) {
      icon = <FilterOutlined style={{ fontSize: 48, color: token.colorTextTertiary }} />;
      description = "No movies match your filters. Try adjusting them.";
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
    <section aria-label="Movie results">
      <MediaGrid
        items={movies}
        keyFn={(movie) => String(movie.id)}
        renderCard={(movie) => <MediaCard {...toMediaSummary(movie, "movie")} onKnowMore={onKnowMore} />}
      />
    </section>
  );
}

export default Movies;
