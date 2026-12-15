import { Row, Col, Card, Typography } from "antd";
import { POSTER_URL } from "../constants/ui";
import { FONT_SIZE } from "../constants/typography";
import { SectionHeader } from "./SectionHeader";
import { PosterPlaceholder } from "./PosterPlaceholder";
import CardLink from "./CardLink";
import { useGridKeys } from "../hooks/useGridKeys";

export interface MediaCardGridItem {
  id: number;
  posterPath: string | null;
  name: string;
  subtitle?: string;
  /** Overrides the grid's `mediaType`, for grids mixing movies and TV (person Crew tab). */
  mediaType?: "movie" | "tv";
}

interface MediaCardGridProps {
  title?: string;
  items: MediaCardGridItem[];
  mediaType: "movie" | "tv";
  limit?: number;
}

export function MediaCardGrid({ title, items, mediaType, limit = 20 }: MediaCardGridProps) {
  const onGridKeyDown = useGridKeys();
  if (!items || items.length === 0) return null;

  return (
    <>
      {title && <SectionHeader title={title} />}
      <Row gutter={[12, 16]} onKeyDown={onGridKeyDown}>
        {items.slice(0, limit).map((item) => (
          <Col key={`${item.mediaType ?? mediaType}-${item.id}`} xs={8} sm={6} md={4} lg={3}>
            {/* Named by its visible text (title, then subtitle), not an
                aria-label: a label of the title alone left out the year or
                role the card shows (label in name, backlog 76). So the
                poster's alt is empty and the placeholder is hidden. */}
            <CardLink to={`/${item.mediaType ?? mediaType}/${item.id}`}>
            <Card
              hoverable
              size="small"
              cover={
                item.posterPath ? (
                  <img
                    src={`${POSTER_URL}${item.posterPath}`}
                    alt=""
                    className="rec-card-img"
                    loading="lazy"
                  />
                ) : (
                  <PosterPlaceholder className="rec-card-img" aria-hidden />
                )
              }
              styles={{ body: { padding: "6px 8px" } }}
            >
              <Typography.Text style={{ fontSize: FONT_SIZE.caption, display: "block" }}>{item.name}</Typography.Text>
              {item.subtitle && (
                <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption }}>{item.subtitle}</Typography.Text>
              )}
            </Card>
            </CardLink>
          </Col>
        ))}
      </Row>
    </>
  );
}
