import type { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Button, Col, Row, Space, Typography } from "antd";
import {
  BookFilled, BookOutlined, EyeFilled, EyeOutlined, LeftOutlined, PlusOutlined, StarFilled, StarOutlined,
} from "@ant-design/icons";
import { RatingModal } from "./watchlist/RatingModal";
import { AddToListModal } from "./AddToListModal";
import { MarkWatchedModal } from "./MarkWatchedModal";
import { DidNotFinishButton } from "./DidNotFinishButton";
import { RewatchControls } from "./RewatchControls";
import { FollowNudge } from "./FollowNudge";
import { PosterPlaceholder } from "./PosterPlaceholder";
import { useActionIconColor } from "../hooks/useActionIconColor";
import type { TitleActions } from "../hooks/useTitleActions";
import type { NudgeCandidate } from "../utils/followNudge";
import { goBack } from "../utils/goBack";
import { formatUserScore } from "../utils/userScore";
import { ACCENT_COLOR, BACKDROP_URL, IMG_URL, IN_WATCHLIST_BLUE, WATCHED_GREEN } from "../constants/ui";

interface Props {
  actions: TitleActions;
  /** Computed only while the nudge shows: it reads the whole detail answer. */
  nudgeCandidates: () => NudgeCandidate[];
  /** Actions only one kind of title has (a movie's collection link), after the shared ones. */
  extraActions?: ReactNode;
  /** Everything under the actions: overview, facts, descriptions, genres, TV tracking. */
  children?: ReactNode;
}

/**
 * The top half of a movie or TV page (shared-detail-header): backdrop, Back,
 * poster, title, the title actions and their dialogs, written once for both.
 */
export function DetailHeader({ actions, nudgeCandidates, extraActions, children }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as { from?: string; [key: string]: unknown } | null;
  const idleIconColor = useActionIconColor();
  const { summary, inWatchlist, watched, myRating } = actions;
  const { id, type, title, posterPath, backdropPath, voteAverage } = summary;
  const hasBackdrop = !!backdropPath;

  return (
    <>
      {hasBackdrop && (
        <div className="detail-backdrop-hero">
          <img className="detail-backdrop-img" src={`${BACKDROP_URL}${backdropPath}`} alt={`${title} backdrop`} />
          <div className="detail-backdrop-gradient" />
        </div>
      )}

      <div
        className={hasBackdrop ? "detail-glass-card glass-overlay-card" : "detail-container"}
        style={!hasBackdrop ? { paddingBottom: 16 } : undefined}
      >
        <Button
          icon={<LeftOutlined />}
          onClick={() => goBack(navigate, {
            from: locationState?.from,
            state: { ...locationState, isReturn: true },
            fallback: type === "movie" ? "/movies" : "/tv",
          })}
          style={{ marginBottom: 16 }}
        >
          Back
        </Button>

        <Row gutter={[24, 24]}>
          <Col xs={24} sm={8} md={6}>
            {posterPath ? (
              <img src={`${IMG_URL}${posterPath}`} alt={title} className="detail-poster-img" />
            ) : (
              <PosterPlaceholder className="detail-poster-img" />
            )}
          </Col>
          <Col xs={24} sm={16} md={18}>
            <Space direction="vertical" size={12} style={{ width: "100%" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <Typography.Title level={2} style={{ margin: 0 }}>{title}</Typography.Title>
                <motion.button
                  onClick={actions.onWatchlistClick}
                  whileTap={{ scale: 0.85 }}
                  animate={{ scale: inWatchlist ? 1.1 : 1 }}
                  aria-label={inWatchlist ? "Remove from watchlist" : "Add to watchlist"}
                  style={{ background: "none", border: "none", cursor: "pointer", color: inWatchlist ? IN_WATCHLIST_BLUE : idleIconColor, fontSize: "1.5rem" }}
                >
                  {inWatchlist ? <BookFilled /> : <BookOutlined />}
                </motion.button>
                <motion.button
                  onClick={actions.onWatchedClick}
                  whileTap={{ scale: 0.85 }}
                  animate={{ scale: watched ? 1.1 : 1 }}
                  aria-label={watched ? "Unmark as watched" : "Mark as watched"}
                  style={{ background: "none", border: "none", cursor: "pointer", color: watched ? WATCHED_GREEN : idleIconColor, fontSize: "1.5rem" }}
                >
                  {watched ? <EyeFilled /> : <EyeOutlined />}
                </motion.button>
                <Button
                  icon={myRating ? <StarFilled style={{ color: ACCENT_COLOR }} /> : <StarOutlined />}
                  onClick={actions.openRating}
                  aria-label={type === "movie" ? "Rate this movie" : "Rate this show"}
                >
                  {myRating ? `${formatUserScore(myRating.userRating)}/10` : "Rate"}
                </Button>
                <Button icon={<PlusOutlined />} onClick={actions.openList}>
                  Add to List
                </Button>
                <DidNotFinishButton
                  mediaId={id} mediaType={type} title={title} posterPath={posterPath}
                  voteAverage={voteAverage} watched={watched}
                />
                {watched && <RewatchControls mediaId={id} mediaType={type} title={title} />}
                {extraActions}
              </div>

              {actions.showNudge && (
                <FollowNudge candidates={nudgeCandidates()} onDismiss={actions.dismissNudge} />
              )}

              {children}
            </Space>
          </Col>
        </Row>
      </div>

      <TitleDialogs actions={actions} />
    </>
  );
}

/** The detail page's three title dialogs, driven by `useTitleActions`. */
function TitleDialogs({ actions }: { actions: TitleActions }) {
  const { summary } = actions;
  return (
    <>
      {actions.ratingOpen && (
        <RatingModal
          title={summary.title}
          existing={actions.myRating}
          onSave={actions.saveRating}
          onRemove={actions.removeRating}
          onClose={actions.closeRating}
        />
      )}

      <AddToListModal
        open={actions.listOpen}
        onClose={actions.closeList}
        mediaId={summary.id}
        mediaType={summary.type}
        title={summary.title}
        posterPath={summary.posterPath}
        voteAverage={summary.voteAverage}
      />

      <MarkWatchedModal
        open={actions.markWatchedOpen}
        mediaId={summary.id}
        mediaType={summary.type}
        onCancel={actions.closeMarkWatched}
        onConfirm={actions.confirmMarkWatched}
      />
    </>
  );
}
