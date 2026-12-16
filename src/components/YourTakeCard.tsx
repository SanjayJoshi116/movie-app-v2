import { Button, Card, Space, Typography } from "antd";
import { EditOutlined, StarFilled } from "@ant-design/icons";
import { FONT_SIZE } from "../constants/typography";
import { formatDateInTz } from "../utils/formatDate";
import { formatUserScore, scoreGapText } from "../utils/userScore";
import type { RatingEntry } from "../types";

interface Props {
  rating: RatingEntry;
  /** TMDB's score and vote count as the page loaded them, not the stored copy. */
  tmdbScore?: number;
  tmdbVotes?: number;
  /** Opens the page's rating dialog (the same one as the header's Rate). */
  onEdit: () => void;
}

/**
 * The user's own rating and review, first in a detail page's Reviews section
 * (your-take-card). Read from the ratings already loaded, never a request.
 */
export function YourTakeCard({ rating, tmdbScore, tmdbVotes, onEdit }: Props) {
  const review = (rating.review ?? "").trim();
  const gapText = scoreGapText(rating.userRating, tmdbScore, tmdbVotes);
  return (
    <Card size="small">
      <Space direction="vertical" size={8} style={{ width: "100%" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
          <Typography.Title level={5} style={{ margin: 0 }}>Your take</Typography.Title>
          {/* The score is the record here; the header's Rate button is the action. */}
          <span className="accent-figure" style={{ fontSize: FONT_SIZE.emphasis, fontWeight: 600 }}>
            <StarFilled aria-hidden /> {formatUserScore(rating.userRating)}/10
          </span>
          {gapText && (
            <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption }}>{gapText}</Typography.Text>
          )}
          {/* ratedAt is an instant: the device's day, never its UTC date part. */}
          <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption }}>
            Rated {formatDateInTz(rating.ratedAt)}
          </Typography.Text>
        </div>
        {review && (
          <Typography.Paragraph
            style={{ marginBottom: 0, whiteSpace: "pre-line" }}
            ellipsis={{ rows: 4, expandable: true, symbol: "more" }}
          >
            {review}
          </Typography.Paragraph>
        )}
        <div>
          <Button size="small" icon={<EditOutlined />} onClick={onEdit}>
            {review ? "Edit your rating" : "Add a review"}
          </Button>
        </div>
      </Space>
    </Card>
  );
}
