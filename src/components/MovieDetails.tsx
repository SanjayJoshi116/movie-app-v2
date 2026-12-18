import { LinkTags } from "./LinkTags";
import { keywordLinks, studioLinks } from "../utils/detailLinks";
import {
  Row, Col, Tag, Typography, Descriptions,
  Statistic, Card, Space, Image,
} from "antd";
import { StarFilled, UnorderedListOutlined } from "@ant-design/icons";
import { DetailHeader } from "./DetailHeader";
import { useTitleActions } from "../hooks/useTitleActions";
import { nudgeCandidates } from "../utils/followNudge";
import { formatDateDMY } from "../utils/formatDate";
import { InfoTooltip } from "./InfoTooltip";
import { SectionHeader } from "./SectionHeader";
import { WatchProviders } from "./WatchProviders";
import { MediaCardGrid } from "./MediaCardGrid";
import CardLink from "./CardLink";
import { ReviewsSection } from "./ReviewsSection";
import { YourTakeCard } from "./YourTakeCard";
import { TrailerEmbed } from "./TrailerEmbed";
import { PosterPlaceholder } from "./PosterPlaceholder";
import { FONT_SIZE } from "../constants/typography";
import type { TMDBMovieDetail, TMDBProviderRegion, TMDBReleaseDates } from "../types";
import { ACCENT_COLOR, IMG_URL, BACKDROP_ORIGINAL_URL } from "../constants/ui";
import { filterByGenreOverlap, genreIdsOf } from "../utils/filterByGenreOverlap";
import { pickRegion, regionName } from "../utils/region";
import { useRegion } from "../hooks/useRegion";
import { arrayOr, isRecord } from "../utils/appended";
import { LinkButton } from "./LinkButton";

// USD amounts: grouped the US way whatever the browser locale (no "1.000.000 $").
const USD_AMOUNT = new Intl.NumberFormat("en-US");

type ReleaseDateEntry = TMDBReleaseDates["results"][number];

type RecommendationItem = { id: number; poster_path: string | null; title: string; genre_ids: number[] };
type SimilarMovieItem = RecommendationItem;

export type MovieDetailData = Omit<
  TMDBMovieDetail,
  "recommendations" | "reviews" | "similarMovies" | "watchProviders"
> & {
  reviews: Array<{ id: string; author: string; content: string }>;
  recommendations: RecommendationItem[];
  similarMovies: SimilarMovieItem[];
  watchProviders: Record<string, TMDBProviderRegion>;
};

interface Props {
  movie: MovieDetailData;
}

export function renderCertifications(certs: ReleaseDateEntry[], region: string): string {
  if (!Array.isArray(certs)) return "N/A";
  // Each country entry is guarded too: one malformed entry must empty only
  // this cell, never throw and take the page down (load-states).
  const byRegion = Object.fromEntries(
    certs
      .map((c) => [
        c?.iso_3166_1,
        arrayOr<ReleaseDateEntry["release_dates"][number]>(c?.release_dates).find((r) => r?.certification)?.certification,
      ] as const)
      .filter((entry): entry is readonly [string, string] => typeof entry[0] === "string" && Boolean(entry[1])),
  );
  const picked = pickRegion(byRegion, region);
  if (!picked.data) return "Not Rated";
  return picked.fallback ? `${picked.data} (US)` : picked.data;
}

const MovieDetails = ({ movie }: Props) => {
  const region = useRegion();

  const {
    id, title, overview, release_date, poster_path, backdrop_path, genres, runtime,
    budget, revenue, status, original_language, credits, images, videos,
    recommendations, reviews, similarMovies, watchProviders, certifications,
    vote_average,
  } = movie;

  const actions = useTitleActions({
    id, type: "movie", title, posterPath: poster_path, backdropPath: backdrop_path, voteAverage: vote_average ?? 0,
  });

  const sourceGenreIds = genreIdsOf(genres);
  const similarFiltered = filterByGenreOverlap(similarMovies, sourceGenreIds);
  const recommendationsFiltered = filterByGenreOverlap(recommendations, sourceGenreIds);
  const cast = credits?.cast ?? [];
  const directors = (credits?.crew ?? [])
    .filter((c) => c.job === "Director")
    .map((c) => c.name)
    .join(", ");
  const collectionRef = isRecord(movie.belongs_to_collection)
    && Number.isInteger(movie.belongs_to_collection.id) && movie.belongs_to_collection.id > 0
    ? movie.belongs_to_collection
    : null;

  const studios = studioLinks(movie.production_companies);
  const keywords = keywordLinks(movie.keywords);

  return (
    <div>
      <DetailHeader
        actions={actions}
        nudgeCandidates={() => nudgeCandidates("movie", movie)}
        extraActions={collectionRef && (
          // collection-pages: the franchise, its progress and "Save collection as list".
          <LinkButton icon={<UnorderedListOutlined />} to={`/collection/${collectionRef.id}`}>
            {collectionRef.name?.trim() ? `Part of ${collectionRef.name.trim()}` : "Part of its collection"}
          </LinkButton>
        )}
      >
        <Typography.Paragraph style={{ fontSize: FONT_SIZE.body, lineHeight: 1.7 }}>{overview}</Typography.Paragraph>

        <Row gutter={[16, 8]}>
          <Col>
            <Statistic
              title={<>TMDB Rating<InfoTooltip title="Score from The Movie Database (TMDB) community, not a critic score." /></>}
              value={vote_average?.toFixed(1)}
              prefix={<StarFilled style={{ color: ACCENT_COLOR }} />}
            />
          </Col>
          {typeof runtime === "number" && runtime > 0 && (
            <Col>
              <Statistic title="Runtime" value={`${runtime} min`} />
            </Col>
          )}
          {budget ? (
            <Col>
              <Statistic title="Budget (USD)" value={budget} prefix="$" formatter={(v) => USD_AMOUNT.format(Number(v))} />
            </Col>
          ) : null}
        </Row>

        <Descriptions column={{ xs: 1, sm: 2 }} size="small" bordered>
          <Descriptions.Item label="Release Date">{release_date ? formatDateDMY(release_date) : "-"}</Descriptions.Item>
          <Descriptions.Item label="Status">{status}</Descriptions.Item>
          <Descriptions.Item label="Language">{original_language?.toUpperCase()}</Descriptions.Item>
          <Descriptions.Item label={<>Certification<InfoTooltip title={`Content rating for ${regionName(region)} (the US rating, marked "(US)", when TMDB has none for it).`} /></>}>{renderCertifications(certifications, region)}</Descriptions.Item>
          {directors && <Descriptions.Item label="Director">{directors}</Descriptions.Item>}
          {/* company-keyword-pages: from the same detail answer; a missing list hides its row. */}
          {studios.length > 0 && (
            <Descriptions.Item label="Studios" span={2}><LinkTags links={studios} to={(id) => `/company/${id}`} /></Descriptions.Item>
          )}
          {keywords.length > 0 && (
            <Descriptions.Item label="Keywords" span={2}><LinkTags links={keywords} to={(id) => `/keyword/${id}`} /></Descriptions.Item>
          )}
          {revenue ? <Descriptions.Item label="Revenue (USD)">${USD_AMOUNT.format(revenue)}</Descriptions.Item> : null}
        </Descriptions>

        {genres && genres.length > 0 && (
          <Space wrap>
            {genres.map((g) => (
              <Tag key={g.id} color="gold">{g.name}</Tag>
            ))}
          </Space>
        )}
      </DetailHeader>


      {/* Sections below the glass card */}
      <div className="detail-container">
        {/* Watch Providers */}
        {watchProviders && (
          <>
            <SectionHeader title="Where to Watch" />
            <WatchProviders providers={watchProviders} title={title} />
          </>
        )}

        {/* Cast - horizontal scroll */}
        {cast.length > 0 && (
          <>
            <SectionHeader title="Cast" />
            <div className="cast-scroll-container">
              {cast.slice(0, 15).map((actor, i) => (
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
                    <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption }}>{actor.character}</Typography.Text>
                  </Card>
                  </CardLink>
                </div>
              ))}
            </div>
          </>
        )}

        <MediaCardGrid
          title="Recommendations"
          items={recommendationsFiltered.map((rec) => ({ id: rec.id, posterPath: rec.poster_path, name: rec.title }))}
          mediaType="movie"
        />

        <MediaCardGrid
          title="Similar Movies"
          items={similarFiltered.map((m) => ({ id: m.id, posterPath: m.poster_path, name: m.title }))}
          mediaType="movie"
        />

        {/* Videos — trailers only */}
        {videos?.results?.filter((v) => v.type === "Trailer").length > 0 && (
          <>
            <SectionHeader title="Trailers" />
            <Row gutter={[16, 16]}>
              {videos.results.filter((v) => v.type === "Trailer").map((video) => (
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
              tmdbVotes={movie.vote_count}
              onEdit={actions.openRating}
            />
          )}
        />
      </div>
    </div>
  );
};

export default MovieDetails;
