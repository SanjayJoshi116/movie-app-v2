import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Col, Row, Spin, Tooltip, Typography } from "antd";
import { EyeInvisibleOutlined } from "@ant-design/icons";
import { getFollowSuggestions, isCurrentSession, currentSessionGeneration, SessionEndedError } from "../api/userApi";
import type { FollowSuggestionDTO } from "../types/domain";
import { useFollowedPeople } from "../hooks/useFollowedPeople";
import type { HiddenPeople } from "../hooks/useHiddenSuggestions";
import { useToast } from "../hooks/useToast";
import { getApiError } from "../utils/apiError";
import { personLabel } from "../utils/personLabel";
import { plural } from "../utils/plural";
import PersonCard from "./PersonCard";
import { LoadError } from "./LoadError";

/**
 * "People you keep seeing" (follow-suggestions): actors in many of the user's
 * watched titles, with Follow (acting scope) and "Not interested". Nothing is
 * shown when there are no suggestions.
 */
export function FollowSuggestions({ hiddenPeople }: { hiddenPeople: HiddenPeople }) {
  const navigate = useNavigate();
  const { followed, isFollowing, loading: followsLoading } = useFollowedPeople();
  const { hide, unhide, hidden, loading: hiddenLoading } = hiddenPeople;
  // Both lists start empty and load after mount: asking before they land
  // would cost a recount whose answer is thrown away.
  const ready = !followsLoading && !hiddenLoading;
  const { showError, showUndo } = useToast();
  const [suggestions, setSuggestions] = useState<FollowSuggestionDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  // Refetched when who is followed or hidden changes (here, in another tab,
  // or by a restore): the server leaves both out, and an unfollow or a
  // restore can bring someone back.
  const followedKey = useMemo(() => followed.map((p) => p.personId).sort((a, b) => a - b).join(","), [followed]);
  const hiddenKey = useMemo(() => hidden.map((h) => h.personId).sort((a, b) => a - b).join(","), [hidden]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const gen = currentSessionGeneration();
    setError(false);
    getFollowSuggestions()
      .then((res) => { if (!cancelled && isCurrentSession(gen)) setSuggestions(res.data); })
      .catch(() => { if (!cancelled && isCurrentSession(gen)) setError(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [ready, followedKey, hiddenKey, retryToken]);

  // A follow or hide made here leaves at once, before the refetch lands.
  const hiddenIds = useMemo(() => new Set(hidden.map((h) => h.personId)), [hidden]);
  const shown = suggestions.filter((s) => !isFollowing(s.personId) && !hiddenIds.has(s.personId));

  const onHide = useCallback(async (s: FollowSuggestionDTO) => {
    const label = personLabel(s.name, s.personId);
    try {
      const gen = currentSessionGeneration();
      await hide(s.personId, s.name);
      showUndo(`Won't suggest ${label} again`, `person-${s.personId}`, () => {
        if (!isCurrentSession(gen)) return;
        unhide(s.personId).catch((err) => {
          if (!(err instanceof SessionEndedError)) showError(getApiError(err, "Failed to undo."));
        });
      });
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Failed to hide this suggestion."));
    }
  }, [hide, unhide, showError, showUndo]);

  if (shown.length === 0 && !error) {
    return loading ? <div aria-label="Loading suggestions" style={{ marginTop: 32 }}><Spin /></div> : null;
  }

  return (
    <section aria-labelledby="follow-suggestions-heading" style={{ marginTop: 32, marginBottom: 32 }}>
      <Typography.Title level={4} id="follow-suggestions-heading" style={{ marginBottom: 4 }}>
        People you keep seeing
      </Typography.Title>
      {shown.length === 0 ? (
        <LoadError title="Couldn't load suggestions" onRetry={() => setRetryToken((t) => t + 1)} />
      ) : (
        <>
          <Typography.Paragraph type="secondary">
            Actors in many of the titles you've watched. Follow one to hear about their new work.
          </Typography.Paragraph>
          <Row gutter={[16, 16]}>
            {shown.map((s) => {
              const label = personLabel(s.name, s.personId);
              return (
                <Col key={s.personId} xs={12} sm={8} md={6} lg={4}>
                  <PersonCard
                    person={{ id: s.personId, name: s.name, profile_path: s.profilePath }}
                    onClick={() => navigate(`/person/${s.personId}`)}
                    followScope="acting"
                    subtitle={`In ${plural(s.count, "title", "titles")} you've watched`}
                    extraAction={
                      <Tooltip title="Not interested">
                        <Button
                          size="small"
                          icon={<EyeInvisibleOutlined />}
                          aria-label={`Not interested in ${label}`}
                          onClick={(e) => { e.stopPropagation(); void onHide(s); }}
                        />
                      </Tooltip>
                    }
                  />
                </Col>
              );
            })}
          </Row>
        </>
      )}
    </section>
  );
}
