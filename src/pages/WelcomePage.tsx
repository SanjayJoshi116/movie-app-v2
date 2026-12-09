import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Button, Col, Row, Skeleton, Space, Typography, theme } from "antd";
import { StarFilled } from "@ant-design/icons";
import { fetchTrending } from "../api/tmdb";
import { useRatingsContext } from "../context/RatingsContext";
import { RatingModal } from "../components/watchlist/RatingModal";
import { LoadError } from "../components/LoadError";
import { PosterPlaceholder } from "../components/PosterPlaceholder";
import { useToast } from "../hooks/useToast";
import { usePageTitle } from "../hooks/usePageTitle";
import { getApiError } from "../utils/apiError";
import { resultsOf } from "../utils/appended";
import { mediaLabel } from "../utils/mediaLabel";
import { toMediaSummary, type MediaSummary } from "../utils/mediaSummary";
import { titleKey } from "../utils/titleKey";
import { FONT_SIZE } from "../constants/typography";
import { pageVariants, POSTER_URL } from "../constants/ui";
import { isLiked } from "../constants/taste";
import type { TMDBMovieSummary, TMDBTVSummary } from "../types/tmdb";

/** Movies and shows alternating, each title once (by type and id). */
export function interleaveTitles(movies: MediaSummary[], shows: MediaSummary[]): MediaSummary[] {
  const out: MediaSummary[] = [];
  const keys = new Set<string>();
  for (let i = 0; i < Math.max(movies.length, shows.length); i++) {
    for (const item of [movies[i], shows[i]]) {
      if (!item) continue;
      const k = titleKey(item.id, item.type);
      if (keys.has(k)) continue;
      keys.add(k);
      out.push(item);
    }
  }
  return out;
}

const TILE_SPAN = { xs: 8, sm: 6, md: 4, xl: 3 } as const;

/**
 * After sign-up (taste-seed): rate a few popular titles you've already seen,
 * so For You has something to start from. Ratings only: nothing is marked
 * watched, so no watch dates are invented.
 */
function WelcomePage() {
  const { token } = theme.useToken();
  const { showSuccess, showError } = useToast();
  const ratings = useRatingsContext();
  const navigate = useNavigate();
  usePageTitle("Welcome");

  const [titles, setTitles] = useState<MediaSummary[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const [rating, setRating] = useState<MediaSummary | null>(null);
  // Titles rated on this visit and their scores, for the count and the way
  // onward. Only a liked score seeds For You, so only that leads there.
  const [ratedHere, setRatedHere] = useState<ReadonlyMap<string, number>>(new Map());

  useEffect(() => {
    let cancelled = false;
    setLoadError(false);
    setTitles(null);
    Promise.all([fetchTrending("movie"), fetchTrending("tv")])
      .then(([movies, shows]) => {
        if (cancelled) return;
        setTitles(interleaveTitles(
          resultsOf<TMDBMovieSummary>(movies.data).map((m) => toMediaSummary(m, "movie")),
          resultsOf<TMDBTVSummary>(shows.data).map((s) => toMediaSummary(s, "tv")),
        ));
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => { cancelled = true; };
  }, [retryToken]);

  const markRated = useCallback((key: string, score: number | null) => {
    setRatedHere((prev) => {
      const next = new Map(prev);
      if (score != null) next.set(key, score); else next.delete(key);
      return next;
    });
  }, []);

  const count = ratedHere.size;
  const likedAny = Array.from(ratedHere.values()).some(isLiked);
  const onward = likedAny ? (
    <Button type="primary" onClick={() => navigate("/recommendations")}>Show my recommendations</Button>
  ) : (
    <Button onClick={() => navigate("/movies")}>Skip for now</Button>
  );

  let body: React.ReactNode;
  if (loadError) {
    body = <LoadError title="Couldn't load popular titles" onRetry={() => setRetryToken((t) => t + 1)} />;
  } else if (titles === null) {
    body = (
      <Row gutter={[16, 16]}>
        {Array.from({ length: 12 }, (_, i) => (
          <Col key={i} {...TILE_SPAN}><Skeleton.Image active className="welcome-skeleton" /></Col>
        ))}
      </Row>
    );
  } else if (titles.length === 0) {
    body = (
      <Typography.Paragraph type="secondary">
        No popular titles to show right now. You can rate any title from its page later.
      </Typography.Paragraph>
    );
  } else {
    body = (
      <Row gutter={[16, 20]} role="list">
        {titles.map((item) => {
          const label = mediaLabel(item.title, item.id);
          const score = ratings.ratings[titleKey(item.id, item.type)]?.userRating;
          return (
            <Col key={titleKey(item.id, item.type)} {...TILE_SPAN} role="listitem">
              <button
                type="button"
                className={`welcome-tile${score != null ? " welcome-tile-rated" : ""}`}
                onClick={() => setRating(item)}
                aria-label={score != null ? `Change rating: ${label}, rated ${score}` : `Rate ${label}`}
              >
                <span className="welcome-poster">
                  {item.posterPath ? (
                    <img src={`${POSTER_URL}${item.posterPath}`} alt="" loading="lazy" />
                  ) : (
                    <PosterPlaceholder className="welcome-poster-img" aria-hidden />
                  )}
                  {score != null && (
                    <span className="welcome-score" style={{ background: token.colorBgElevated }} aria-hidden>
                      <StarFilled className="accent-figure" style={{ fontSize: 14 }} />
                      <span className="accent-figure">{score}</span>
                    </span>
                  )}
                </span>
                <span className="welcome-title" style={{ fontSize: FONT_SIZE.caption }}>{label}</span>
              </button>
            </Col>
          );
        })}
      </Row>
    );
  }

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" transition={{ duration: 0.2 }}>
      <div className="welcome-header">
        <div>
          <Typography.Title level={2} style={{ marginTop: 0 }}>Rate a few titles you've seen</Typography.Title>
          <Typography.Paragraph type="secondary" style={{ maxWidth: 640 }}>
            Your ratings tell For You what you like, so it has something to start from.
            Rating a title doesn't add it to Watched. Pick any you remember; skip the rest.
          </Typography.Paragraph>
        </div>
        <Space wrap align="center">
          <Typography.Text style={{ color: token.colorTextSecondary }} aria-live="polite">
            {count} rated{count > 0 && !likedAny ? " · only ratings above 4 shape For You" : ""}
          </Typography.Text>
          {onward}
        </Space>
      </div>
      {body}
      {titles !== null && titles.length > 0 && !loadError && (
        <div className="welcome-footer">{onward}</div>
      )}
      {rating && (
        <RatingModal
          title={mediaLabel(rating.title, rating.id)}
          existing={ratings.get(rating.id, rating.type)}
          onSave={async (score, review) => {
            const label = mediaLabel(rating.title, rating.id);
            try {
              await ratings.set(rating.id, rating.type, label, score, review);
              markRated(titleKey(rating.id, rating.type), score);
              showSuccess(`Rated ${label} ${score}/10`);
            } catch (err) {
              showError(getApiError(err, "Failed to save rating."));
              throw err;
            }
          }}
          onRemove={async () => {
            const label = mediaLabel(rating.title, rating.id);
            try {
              await ratings.remove(rating.id, rating.type);
              markRated(titleKey(rating.id, rating.type), null);
              showSuccess(`Removed your rating of ${label}`);
            } catch (err) {
              showError(getApiError(err, "Failed to remove rating."));
              throw err;
            }
          }}
          onClose={() => setRating(null)}
        />
      )}
    </motion.div>
  );
}

export default WelcomePage;
