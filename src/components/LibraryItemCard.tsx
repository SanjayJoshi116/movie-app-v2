import { memo } from "react";
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { Card, Checkbox, Typography } from "antd";
import MarqueeTitle from "./MarqueeTitle";
import { POSTER_URL } from "../constants/ui";
import { FONT_SIZE } from "../constants/typography";
import { PosterPlaceholder } from "./PosterPlaceholder";
import CardLink from "./CardLink";

interface Props {
  posterPath: string | null;
  title: string;
  /** Detail-page path: the poster link's real href (keyboard, new tab). */
  to: string;
  /** Plain-click/Enter navigation, so callers can pass click-time router state. */
  onOpen: () => void;
  /** ranked-lists: the title's place in a ranked list, on the poster's corner. */
  rank?: number | null;
  tags?: ReactNode;
  /** item-notes: the user's own line, under the title; nothing shown when blank. */
  note?: string;
  actionButtons?: ReactNode;
  footer?: ReactNode;
  /** Select mode (library-bulk-actions): a checkbox replaces the action buttons. */
  selectable?: boolean;
  selected?: boolean;
  /** `shift`: extend the selection from the last toggled card. */
  onSelect?: (shift: boolean) => void;
}

const LibraryItemCard = ({
  posterPath, title, to, onOpen, rank, tags, note, actionButtons, footer, selectable, selected, onSelect,
}: Props) => {
  // In select mode the card's own actions are hidden; the poster still opens the title.
  const actions = selectable ? (
    // Outside the poster link: a control can't be nested in a link.
    <Checkbox
      checked={selected}
      aria-label={`Select ${title}`}
      onChange={(e) => onSelect?.((e.nativeEvent as MouseEvent).shiftKey === true)}
    />
  ) : actionButtons;
  return (
    <motion.div
      role="article"
      whileHover={{ scale: 1.04, y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
      style={{ height: "100%" }}
    >
      <Card
        hoverable
        className="glass-card"
        style={{ height: "100%" }}
        cover={
          // Poster-only link: the action buttons must stay outside it.
          <div className="ranked-cover">
            <CardLink to={to} onNavigate={onOpen} label={`Open ${title}`}>
              {posterPath ? (
                <img src={`${POSTER_URL}${posterPath}`} alt={title} loading="lazy" className="movie-poster-img" />
              ) : (
                <PosterPlaceholder className="movie-poster-img" />
              )}
            </CardLink>
            {/* Beside the link, not in it: the link's label would hide it from screen readers. */}
            {rank != null && <span className="rank-badge"><span className="visually-hidden">Rank </span>{rank}</span>}
          </div>
        }
        styles={{ body: { padding: "10px 12px" } }}
      >
        <Card.Meta
          title={
            <MarqueeTitle style={{ fontSize: FONT_SIZE.emphasis, lineHeight: "1.3" }}>{title}</MarqueeTitle>
          }
          description={
            (note || tags || actions) && (
              <>
                {note && (
                  // One line in the user's voice (italic, apart from the metadata
                  // tags); the whole note stays in the DOM for screen readers
                  // and shows on hover.
                  <Typography.Text
                    type="secondary"
                    italic
                    ellipsis={{ tooltip: note }}
                    style={{ display: "block", fontSize: FONT_SIZE.caption, marginTop: 2 }}
                  >
                    {note}
                  </Typography.Text>
                )}
                {(tags || actions) && (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4, gap: 8 }}>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{tags}</div>
                    {/* Wraps on a narrow card rather than pushing past its edge. */}
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>{actions}</div>
                  </div>
                )}
              </>
            )
          }
        />
        {footer}
      </Card>
    </motion.div>
  );
};

export default memo(LibraryItemCard);
