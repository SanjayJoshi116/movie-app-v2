import { useState } from "react";
import { Alert, Avatar, Button, Space, Typography } from "antd";
import { UserOutlined } from "@ant-design/icons";
import { useFollowedPeople } from "../hooks/useFollowedPeople";
import { useToast } from "../hooks/useToast";
import { getApiError } from "../utils/apiError";
import { personLabel } from "../utils/personLabel";
import { IMG_URL } from "../constants/ui";
import { FONT_SIZE } from "../constants/typography";
import { FOLLOW_SCOPE_LABELS } from "../constants/followScopes";
import type { NudgeCandidate } from "../utils/followNudge";

interface Props {
  candidates: NudgeCandidate[];
  onDismiss: () => void;
}

/**
 * After a 9-or-more rating on a detail page (follow-nudge): offers to follow
 * the title's makers and lead. Mounted only then, so the follow list's lazy
 * fetch starts only then. It never offers Follow over an unknown state: no
 * buttons while the list loads, nothing at all if it failed.
 */
export function FollowNudge({ candidates, onDismiss }: Props) {
  const { isFollowing, follow, loading, error } = useFollowedPeople();
  const { showSuccess, showError } = useToast();
  const [pending, setPending] = useState<ReadonlySet<number>>(new Set());

  if (error) return null;
  const offered = loading ? [] : candidates.filter((c) => !isFollowing(c.id));
  if (!loading && offered.length === 0) return null;

  const followOne = async (c: NudgeCandidate) => {
    const label = personLabel(c.name, c.id);
    setPending((prev) => new Set(prev).add(c.id));
    try {
      await follow(c.id, c.name, c.profilePath, c.scope);
      showSuccess(`Following ${label} (${FOLLOW_SCOPE_LABELS[c.scope]})`);
    } catch (err) {
      showError(getApiError(err, "Failed to update follow status."));
    } finally {
      setPending((prev) => {
        const next = new Set(prev);
        next.delete(c.id);
        return next;
      });
    }
  };

  return (
    <Alert
      type="info"
      message="Want more from the people behind it?"
      description={
        loading ? (
          <Typography.Text type="secondary">Checking who you follow…</Typography.Text>
        ) : (
          <Space direction="vertical" size={8} style={{ width: "100%" }}>
            {offered.map((c) => {
              const label = personLabel(c.name, c.id);
              return (
                <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Avatar size={32} src={c.profilePath ? `${IMG_URL}${c.profilePath}` : undefined} icon={<UserOutlined />} alt="" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Typography.Text strong ellipsis style={{ display: "block" }}>{label}</Typography.Text>
                    <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption }}>
                      {c.role} · {FOLLOW_SCOPE_LABELS[c.scope]}
                    </Typography.Text>
                  </div>
                  <Button
                    size="small"
                    type="primary"
                    loading={pending.has(c.id)}
                    onClick={() => followOne(c)}
                    aria-label={`Follow ${label}`}
                  >
                    Follow
                  </Button>
                </div>
              );
            })}
          </Space>
        )
      }
      action={<Button size="small" onClick={onDismiss}>Not now</Button>}
    />
  );
}
