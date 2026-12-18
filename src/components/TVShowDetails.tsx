import { useState } from "react";
import { LinkTags } from "./LinkTags";
import { keywordLinks, studioLinks } from "../utils/detailLinks";
import { useLocation } from "react-router";
import EpisodeGuide from "./EpisodeGuide";
import {
  Row, Col, Button, Tag, Typography, Descriptions,
  Statistic, Card, Space, Divider, Image, Collapse, Popconfirm, Alert,
} from "antd";
import {
  StarFilled, PlusOutlined, PlayCircleOutlined, MinusOutlined, DeleteOutlined,
} from "@ant-design/icons";
import { useToast } from "../hooks/useToast";
import { useEpisodeProgress } from "../hooks/useEpisodeProgress";
import { useTitleActions } from "../hooks/useTitleActions";
import { DetailHeader } from "./DetailHeader";
import { nudgeCandidates } from "../utils/followNudge";
import { getApiError } from "../utils/apiError";
import { formatDateDMY } from "../utils/formatDate";
import { isFinalEpisode } from "../utils/finishShow";
import { parseIntParam } from "../utils/queryParams";
import { InfoTooltip } from "./InfoTooltip";
import { SectionHeader } from "./SectionHeader";
import { WatchProviders } from "./WatchProviders";
import { MediaCardGrid } from "./MediaCardGrid";
import CardLink from "./CardLink";
import { ReviewsSection } from "./ReviewsSection";
import { YourTakeCard } from "./YourTakeCard";
import { TrailerEmbed } from "./TrailerEmbed";
import { PosterPlaceholder } from "./PosterPlaceholder";
import type { TMDBTVDetail, TMDBProviderRegion, TMDBAggregateCreditsFull } from "../types";
import { ACCENT_COLOR, IMG_URL, BACKDROP_ORIGINAL_URL, WATCHED_GREEN } from "../constants/ui";
import { FONT_SIZE } from "../constants/typography";
import { filterByGenreOverlap, genreIdsOf } from "../utils/filterByGenreOverlap";

export type TVShowDetailData = TMDBTVDetail & {
  watchProviders?: Record<string, TMDBProviderRegion>;
  external_ids?: { imdb_id?: string };
  last_air_date?: string;
  next_episode_to_air?: { air_date: string | null } | null;
  aggregate_credits?: TMDBAggregateCreditsFull;
  similar?: { results: TMDBTVDetail["recommendations"] };
  reviews: Array<{ id: string; author: string; content: string }>;
};

interface Props {
  tvShow: TVShowDetailData;
}

const TVShowDetails = ({ tvShow }: Props) => {
  const location = useLocation();
  // `?season=n` from a show-news notification; EpisodeGuide checks the show has it.
  const seasonParam = parseIntParam(new URLSearchParams(location.search).get("season"), { fallback: -1, min: 0 });
  const namedSeason = seasonParam >= 0 ? seasonParam : undefined;
  const { showSuccess, showError } = useToast();
  const actions = useTitleActions({
    id: tvShow.id, type: "tv", title: tvShow.name, posterPath: tvShow.poster_path,
    backdropPath: tvShow.backdrop_path, voteAverage: tvShow.vote_average ?? 0,
  });
  const {
    progress: epProgress, loading: epLoading, error: epError, retry: retryEpProgress, busy: epBusy,
    update: updateEpProgress, clear: clearEpProgress,
  } = useEpisodeProgress(tvShow.id);
  const [epSeason, setEpSeason] = useState<number>(1);
  const [epEpisode, setEpEpisode] = useState<number>(1);
  const [epEditing, setEpEditing] = useState(false);
  // "Not now" on the finish offer lasts for this visit: routes are keyed on
  // the pathname, so the next visit mounts fresh and asks again.
  const [finishDismissed, setFinishDismissed] = useState(false);

  const { watched, watchedLoaded } = actions;
  // Derived, so it covers both a save that just reached the end and a page
  // opened on an older finish. Only once the watched history has loaded:
  // before that (or after a failed load) "not watched" is unknown.
  const offerFinish =
    watchedLoaded && !watched && !finishDismissed && !epLoading && !epError && !epEditing && isFinalEpisode(epProgress, tvShow);

  const {
    name, overview, first_air_date, genres, vote_average,
    number_of_episodes, number_of_seasons, original_language, status,
    last_air_date, next_episode_to_air, networks, external_ids,
    aggregate_credits, similar, recommendations, images, videos, reviews,
  } = tvShow;

  const sourceGenreIds = genreIdsOf(genres);
  const similarFiltered = filterByGenreOverlap(similar?.results, sourceGenreIds);
  const recommendationsFiltered = filterByGenreOverlap(recommendations, sourceGenreIds);
  const castList = aggregate_credits?.cast ?? [];
  const creators = (tvShow.created_by ?? [])
    .map((c) => c.name)
    .join(", ");

  // TMDB's episode count for a season (undefined when the season or count isn't listed).
  const episodeCount = (season: number): number | undefined =>
    tvShow.seasons?.find((s) => s.season_number === season)?.episode_count;
  // The editor's cap, or null when unknown: no listed count, or 0 (an announced
  // season TMDB has no episodes for yet). A 0 cap let "+" reach episode 0,
  // which the server refuses.
  const getMaxEpisodes = (season: number): number | null => {
    const count = episodeCount(season);
    return typeof count === "number" && count > 0 ? count : null;
  };
  const editorMax = getMaxEpisodes(epSeason);

  const studios = studioLinks(tvShow.production_companies);
  const keywords = keywordLinks(tvShow.keywords);

  return (
    <div>
      <DetailHeader actions={actions} nudgeCandidates={() => nudgeCandidates("tv", tvShow)}>
        <Typography.Paragraph style={{ fontSize: FONT_SIZE.body, lineHeight: 1.7 }}>{overview}</Typography.Paragraph>

        <Row gutter={[16, 8]}>
          <Col>
            <Statistic
              title={<>TMDB Rating<InfoTooltip title="Score from The Movie Database (TMDB) community, not a critic score." /></>}
              value={vote_average?.toFixed(1)}
              prefix={<StarFilled style={{ color: ACCENT_COLOR }} />}
            />
          </Col>
          {typeof number_of_seasons === "number" && number_of_seasons > 0 && (
            <Col>
              <Statistic title="Seasons" value={number_of_seasons} />
            </Col>
          )}
          {typeof number_of_episodes === "number" && number_of_episodes > 0 && (
            <Col>
              <Statistic title="Episodes" value={number_of_episodes} />
            </Col>
          )}
        </Row>

        <Descriptions column={{ xs: 1, sm: 2 }} size="small" bordered>
          <Descriptions.Item label="First Air Date">{first_air_date ? formatDateDMY(first_air_date) : "N/A"}</Descriptions.Item>
          <Descriptions.Item label="Status">{status || "N/A"}</Descriptions.Item>
          <Descriptions.Item label="Language">{original_language?.toUpperCase() || "N/A"}</Descriptions.Item>
          <Descriptions.Item label="Last Air Date">{last_air_date ? formatDateDMY(last_air_date) : "N/A"}</Descriptions.Item>
          {creators && (
            <Descriptions.Item label="Created By">{creators}</Descriptions.Item>
          )}
          {/* TMDB lists a TBA episode with a null air date. */}
          {!!next_episode_to_air?.air_date && (
            <Descriptions.Item label="Next Episode">{formatDateDMY(next_episode_to_air.air_date)}</Descriptions.Item>
          )}
          {networks && networks.length > 0 && (
            <Descriptions.Item label="Network">{networks.map((n) => n.name).join(", ")}</Descriptions.Item>
          )}
          {external_ids?.imdb_id && (
            <Descriptions.Item label="IMDb">
              <a href={`https://www.imdb.com/title/${external_ids.imdb_id}`} target="_blank" rel="noopener noreferrer">
                View on IMDb
              </a>
            </Descriptions.Item>
          )}
          {/* company-keyword-pages: from the same detail answer; a missing list hides its row. */}
          {studios.length > 0 && (
            <Descriptions.Item label="Studios" span={2}><LinkTags links={studios} to={(id) => `/company/${id}`} /></Descriptions.Item>
          )}
          {keywords.length > 0 && (
            <Descriptions.Item label="Keywords" span={2}><LinkTags links={keywords} to={(id) => `/keyword/${id}`} /></Descriptions.Item>
          )}
        </Descriptions>

        {genres && genres.length > 0 && (
          <Space wrap>
            {genres.map((g) => (
              <Tag key={g.id} color="gold">{g.name}</Tag>
            ))}
          </Space>
        )}

        {/* Episode progress tracker */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <PlayCircleOutlined style={{ color: WATCHED_GREEN, fontSize: 16 }} />
          {epError ? (
            // Not "no progress": offering Track here could overwrite the real position.
            <>
              <Typography.Text type="secondary">Couldn't load your episode progress.</Typography.Text>
              <Button size="small" type="link" style={{ padding: 0 }} onClick={retryEpProgress}>
                Retry
              </Button>
            </>
          ) : epLoading ? null : epProgress && !epEditing ? (
            <>
              <Typography.Text>
                Currently on{" "}
                <Typography.Text strong>
                  S{String(epProgress.season).padStart(2, "0")}E{String(epProgress.episode).padStart(2, "0")}
                </Typography.Text>
              </Typography.Text>
              {(() => {
                const maxEpisodesThisSeason = getMaxEpisodes(epProgress.season);
                const hasNextInSeason = maxEpisodesThisSeason !== null && epProgress.episode < maxEpisodesThisSeason;
                const hasNextSeason =
                  epProgress.season < (number_of_seasons ?? 0) && episodeCount(epProgress.season + 1) !== 0;
                if (!hasNextInSeason && !hasNextSeason) return null;
                const nextSeason = hasNextInSeason ? epProgress.season : epProgress.season + 1;
                const nextEpisode = hasNextInSeason ? epProgress.episode + 1 : 1;
                return (
                  <Button
                    size="small"
                    type="link"
                    style={{ padding: 0 }}
                    disabled={epBusy}
                    onClick={async () => {
                      try {
                        await updateEpProgress(nextSeason, nextEpisode);
                        showSuccess(`Progress saved: S${String(nextSeason).padStart(2, "0")}E${String(nextEpisode).padStart(2, "0")}`);
                      } catch (err) {
                        showError(getApiError(err, "Failed to save episode progress."));
                      }
                    }}
                  >
                    Next Episode →
                  </Button>
                );
              })()}
              <Button size="small" type="link" style={{ padding: 0 }} onClick={() => {
                setEpSeason(epProgress.season);
                setEpEpisode(epProgress.episode);
                setEpEditing(true);
              }}>
                Edit
              </Button>
              <Popconfirm
                title="Remove episode progress?"
                onConfirm={async () => {
                  try {
                    await clearEpProgress();
                    showSuccess("Episode progress removed.");
                  } catch (err) {
                    showError(getApiError(err, "Failed to remove episode progress."));
                  }
                }}
                okText="Remove"
                okType="danger"
                cancelText="Cancel"
              >
                <Button size="small" type="link" danger style={{ padding: 0 }} icon={<DeleteOutlined />} disabled={epBusy} aria-label="Remove episode progress" />
              </Popconfirm>
            </>
          ) : epEditing ? (
            <>
              <Typography.Text style={{ fontSize: FONT_SIZE.caption }}>S</Typography.Text>
              <Button size="small" icon={<MinusOutlined />} aria-label="Previous season" onClick={() => { setEpSeason((s) => Math.max(1, s - 1)); setEpEpisode(1); }} />
              <Typography.Text style={{ minWidth: 20, textAlign: "center" }}>{epSeason}</Typography.Text>
              <Button size="small" icon={<PlusOutlined />} aria-label="Next season" onClick={() => { setEpSeason((s) => Math.min(s + 1, number_of_seasons || 99)); setEpEpisode(1); }} />
              <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption }}>/{number_of_seasons || "?"}</Typography.Text>
              <Typography.Text style={{ fontSize: FONT_SIZE.caption, marginLeft: 4 }}>E</Typography.Text>
              <Button size="small" icon={<MinusOutlined />} aria-label="Previous episode" onClick={() => setEpEpisode((e) => Math.max(1, e - 1))} />
              <Typography.Text style={{ minWidth: 20, textAlign: "center" }}>{epEpisode}</Typography.Text>
              <Button size="small" icon={<PlusOutlined />} aria-label="Next episode" onClick={() => setEpEpisode((e) => Math.min(e + 1, editorMax ?? Infinity))} />
              {editorMax !== null && (
                <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption }}>/{editorMax}</Typography.Text>
              )}
              <Button
                size="small"
                type="primary"
                disabled={epBusy}
                onClick={async () => {
                  try {
                    await updateEpProgress(epSeason, epEpisode);
                    setEpEditing(false);
                    showSuccess(`Progress saved: S${String(epSeason).padStart(2, "0")}E${String(epEpisode).padStart(2, "0")}`);
                  } catch (err) {
                    // Editor stays open with the chosen season/episode so the user can retry.
                    showError(getApiError(err, "Failed to save episode progress."));
                  }
                }}
              >
                Save
              </Button>
              <Button size="small" onClick={() => setEpEditing(false)}>Cancel</Button>
            </>
          ) : (
            <Button
              size="small"
              type="dashed"
              onClick={() => {
                setEpSeason(1);
                setEpEpisode(1);
                setEpEditing(true);
              }}
            >
              Track episode progress
            </Button>
          )}
        </div>
        {offerFinish && (
          <Alert
            type="info"
            showIcon
            message={`You've reached the final episode. Mark ${name} as watched?`}
            action={
              <Space wrap>
                <Button size="small" type="primary" onClick={actions.openMarkWatched}>
                  Mark as watched
                </Button>
                <Button size="small" onClick={() => setFinishDismissed(true)}>
                  Not now
                </Button>
              </Space>
            }
          />
        )}
      </DetailHeader>


      {/* Sections below the glass card */}
      <div className="detail-container">
        {/* Watch Providers */}
        {tvShow.watchProviders && (
          <>
            <SectionHeader title="Where to Watch" />
            <WatchProviders providers={tvShow.watchProviders} title={tvShow.name} />
          </>
        )}

        {/* Cast - horizontal scroll */}
        {castList.length > 0 && (
          <>
            <SectionHeader title="Cast" />
            <div className="cast-scroll-container">
              {castList.slice(0, 15).map((actor, i) => (
                // One person can be listed twice (two roles): the id alone repeats.
                <div key={`${actor.id}-${i}`} className="cast-scroll-item">
                  {/* Named by its text (name, role), like MediaCardGrid. */}
                  <CardLink to={`/person/${actor.id}`}>
                  <Card
                    hoverable
                    size="small"
                    cover={
                      actor.profile_path ? (
                        <img
                          src={`${IMG_URL}${actor.profile_path}`}
                          alt=""
                          className="cast-card-img-lg"
                          loading="lazy"
                        />
                      ) : (
                        <PosterPlaceholder className="cast-card-img-lg" aria-hidden />
                      )
                    }
                    styles={{ body: { padding: "6px 8px" } }}
                  >
                    <Typography.Text strong style={{ fontSize: FONT_SIZE.caption, display: "block" }}>{actor.name}</Typography.Text>
                    <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption }}>
                      {actor.roles?.[0]?.character || ""}
                    </Typography.Text>
                  </Card>
                  </CardLink>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Episode Guide */}
        {tvShow.seasons?.length > 0 && (
          <>
            <Divider />
            <Collapse
              ghost
              defaultActiveKey={["episode-guide"]}
              items={[{
                key: "episode-guide",
                label: <Typography.Title level={4} style={{ margin: 0 }}>Episode Guide</Typography.Title>,
                children: (
                  <EpisodeGuide
                    tvId={tvShow.id}
                    seasons={tvShow.seasons}
                    progress={epProgress}
                    progressLoading={epLoading}
                    progressError={epError}
                    watched={watched}
                    initialSeason={namedSeason}
                    navigationKey={location.key}
                  />
                ),
              }]}
            />
          </>
        )}

        <MediaCardGrid
          title="Recommendations"
          items={recommendationsFiltered.map((show) => ({
            id: show.id,
            posterPath: show.poster_path,
            name: "name" in show ? show.name : "",
          }))}
          mediaType="tv"
        />

        <MediaCardGrid
          title="Similar TV Shows"
          items={similarFiltered.map((show) => ({
            id: show.id,
            posterPath: show.poster_path,
            name: "name" in show ? show.name : "",
          }))}
          mediaType="tv"
        />

        {/* Videos — trailers only */}
        {videos?.results?.filter((v) => v.type === "Trailer").length > 0 && (
          <>
            <SectionHeader title="Trailers" />
            <Row gutter={[16, 16]}>
              {videos!.results.filter((v) => v.type === "Trailer").map((video) => (
                <Col key={video.id} xs={24} md={12}>
                  <TrailerEmbed videoKey={video.key} name={video.name} />
                  <Typography.Text style={{ display: "block", marginTop: 4, fontSize: FONT_SIZE.caption }}>{video.name}</Typography.Text>
                </Col>
              ))}
            </Row>
          </>
        )}

        {/* Backdrops */}
        {images?.backdrops?.length > 0 && (
          <>
            <SectionHeader title="Images" />
            <Image.PreviewGroup>
              <Row gutter={[12, 12]}>
                {images.backdrops.slice(0, 10).map((image) => (
                  <Col key={image.file_path} xs={12} sm={8} md={6}>
                    <Image
                      src={`${IMG_URL}${image.file_path}`}
                      preview={{ src: `${BACKDROP_ORIGINAL_URL}${image.file_path}` }}
                      alt="Backdrop"
                      className="backdrop-img"
                      style={{ borderRadius: 8 }}
                    />
                  </Col>
                ))}
              </Row>
            </Image.PreviewGroup>
          </>
        )}

        {/* Reviews */}
        <ReviewsSection
          reviews={reviews}
          yourTake={actions.myRating && (
            <YourTakeCard
              rating={actions.myRating}
              tmdbScore={vote_average}
              tmdbVotes={tvShow.vote_count}
              onEdit={actions.openRating}
            />
          )}
        />
      </div>
    </div>
  );
};

export default TVShowDetails;
