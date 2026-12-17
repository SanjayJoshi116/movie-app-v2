import { memo, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Card, Tag, Button, Tooltip, Typography } from "antd";
import { UserOutlined, UserAddOutlined, UserDeleteOutlined } from "@ant-design/icons";
import MarqueeTitle from "./MarqueeTitle";
import { useFollowedPeople } from "../hooks/useFollowedPeople";
import { useToast } from "../hooks/useToast";
import { getApiError } from "../utils/apiError";
import { IMG_URL } from "../constants/ui";
import { FONT_SIZE } from "../constants/typography";
import { PosterPlaceholder } from "./PosterPlaceholder";
import CardLink from "./CardLink";
import { personLabel } from "../utils/personLabel";
import { FollowScopeSelect } from "./FollowScopeSelect";
import type { FollowScope } from "../constants/followScopes";

interface PersonCardPerson {
  id: number;
  name: string;
  profile_path: string | null;
  known_for_department?: string;
}

interface Props {
  person: PersonCardPerson;
  onClick: () => void;
  /** Show the follow's scope picker under the card (the Following page). */
  showScope?: boolean;
  /** The scope a Follow from this card creates (follow-suggestions: acting);
   *  the server's default ("all") otherwise. */
  followScope?: FollowScope;
  /** A line under the name (follow-suggestions: "In 14 titles you've watched"). */
  subtitle?: string;
  /** Another icon button beside Follow, naming the person (follow-suggestions: Not interested). */
  extraAction?: ReactNode;
}

const PersonCard = ({ person, onClick, showScope = false, followScope, subtitle, extraAction }: Props) => {
  const { isFollowing, follow, unfollow, error: followStatusError, loading: followStatusLoading } = useFollowedPeople();
  const { showSuccess, showError } = useToast();
  const following = isFollowing(person.id);
  const label = personLabel(person.name, person.id);

  return (
    <motion.div
      role="article"
      whileHover={{ scale: 1.04, y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
      style={{ cursor: "pointer" }}
      onClick={onClick}
    >
      <Card
        hoverable
        className="glass-card"
        cover={
          // Poster-only link: the Follow button below must stay outside it.
          // The card-level onClick above stays for mouse users.
          <CardLink to={`/person/${person.id}`} onNavigate={onClick} stopPropagation label={`View profile of ${label}`}>
            {person.profile_path ? (
              <img
                src={`${IMG_URL}${person.profile_path}`}
                alt={label}
                loading="lazy"
                className="movie-poster-img"
              />
            ) : (
              <PosterPlaceholder className="movie-poster-img" />
            )}
          </CardLink>
        }
        styles={{ body: { padding: "10px 12px" } }}
        style={{ height: "100%" }}
      >
        <Card.Meta
          title={
            <MarqueeTitle style={{ fontSize: FONT_SIZE.emphasis, lineHeight: "1.3" }}>{label}</MarqueeTitle>
          }
          description={
            <>
            {subtitle && (
              <Typography.Text type="secondary" style={{ display: "block", fontSize: FONT_SIZE.caption, marginTop: 2 }}>
                {subtitle}
              </Typography.Text>
            )}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4, gap: 4, flexWrap: "wrap" }}>
              {person.known_for_department ? (
                <Tag icon={<UserOutlined />} color="default" style={{ margin: 0 }}>
                  {person.known_for_department}
                </Tag>
              ) : <span />}
              {/* While the followed list is loading or failed to load, "Follow" would be
                  a guess, and a follow made during the load would be undone by it. */}
              <Tooltip
                title={
                  followStatusError
                    ? "Couldn't load who you follow. Retry from the Following page."
                    : followStatusLoading ? "Loading follow status" : undefined
                }
              >
              <Button
                size="small"
                disabled={followStatusError || followStatusLoading}
                loading={followStatusLoading}
                type={following ? "default" : "primary"}
                icon={following ? <UserDeleteOutlined /> : <UserAddOutlined />}
                onClick={async (e) => {
                  e.stopPropagation();
                  try {
                    if (following) {
                      await unfollow(person.id);
                      showSuccess(`Unfollowed ${label}`);
                    } else {
                      await follow(person.id, person.name, person.profile_path ?? null, followScope);
                      showSuccess(`Following ${label}`);
                    }
                  } catch (err) {
                    showError(getApiError(err, "Failed to update follow status."));
                  }
                }}
                aria-label={
                  followStatusLoading ? `Loading follow status for ${label}` : following ? `Unfollow ${label}` : `Follow ${label}`
                }
              >
                {followStatusLoading ? "" : following ? "Unfollow" : "Follow"}
              </Button>
              </Tooltip>
              {extraAction}
            </div>
            </>
          }
        />
        {showScope && (
          <div style={{ marginTop: 8 }}>
            <FollowScopeSelect personId={person.id} label={label} />
          </div>
        )}
      </Card>
    </motion.div>
  );
};

export default memo(PersonCard);
