import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Skeleton, Typography } from "antd";
import CardLink from "../CardLink";
import { PosterPlaceholder } from "../PosterPlaceholder";
import { LoadError } from "../LoadError";
import { POSTER_THUMB_URL } from "../../constants/ui";
import { FONT_SIZE } from "../../constants/typography";

interface Props {
  title: string;
  /** The page that owns this strip's data, linked beside the title. */
  to?: string;
  linkText?: string;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  children?: ReactNode;
}

/**
 * One Home strip (personal-home): a heading with a link onward, then a row
 * that scrolls sideways in CSS (no width checks). A strip loading its own data
 * shows its own placeholder and its own error with Retry, so one failure never
 * blanks the others.
 */
export function HomeStrip({ title, to, linkText = "See all", loading, error, onRetry, children }: Props) {
  return (
    <section className="home-strip" aria-label={title}>
      <div className="home-strip-head">
        <Typography.Title level={3} style={{ margin: 0, fontSize: FONT_SIZE.emphasis }}>{title}</Typography.Title>
        {to && !loading && !error && <Link to={to}>{linkText}</Link>}
      </div>
      {loading ? (
        <Skeleton active title={false} paragraph={{ rows: 2 }} />
      ) : error ? (
        <LoadError title={`Couldn't load ${title}`} onRetry={onRetry} />
      ) : (
        <div className="home-strip-row">{children}</div>
      )}
    </section>
  );
}

interface PosterProps {
  to: string;
  title: string;
  posterPath: string | null;
  /** A short line under the title: "S2 E5", "3 years ago". */
  note?: string;
}

/** A poster thumbnail in a strip: the whole tile is the link. */
export function StripPoster({ to, title, posterPath, note }: PosterProps) {
  return (
    <CardLink to={to} label={note ? `${title}, ${note}` : title} className="home-strip-tile">
      {posterPath ? (
        <img src={`${POSTER_THUMB_URL}${posterPath}`} alt="" loading="lazy" className="home-strip-poster" />
      ) : (
        <PosterPlaceholder className="home-strip-poster" aria-hidden />
      )}
      <span className="home-strip-title">{title}</span>
      {note && <Typography.Text type="secondary" className="home-strip-note">{note}</Typography.Text>}
    </CardLink>
  );
}
