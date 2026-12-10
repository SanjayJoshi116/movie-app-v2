import { useState } from "react";
import { Button, Collapse, List, Spin, Tag, Typography } from "antd";
import type { MediaType } from "../types";
import type { useDismissedRecommendations } from "../hooks/useDismissedRecommendations";
import { mediaLabel } from "../utils/mediaLabel";
import { LoadError } from "./LoadError";

type Dismissed = ReturnType<typeof useDismissedRecommendations>;

/**
 * For You's "Hidden from For You" list (dismiss-recommendations): collapsed,
 * and loaded only when opened. "Show again" is reversible, so no confirm step.
 */
export function HiddenRecommendations({ dismissed, onShowAgain }: {
  dismissed: Dismissed;
  onShowAgain: (mediaId: number, mediaType: MediaType, title: string) => Promise<void>;
}) {
  const { dismissed: list, loading, error, retry, request } = dismissed;
  const [open, setOpen] = useState(false);

  const body = error && list.length === 0 ? (
    <LoadError title="Couldn't load the titles you've hidden" onRetry={retry} />
  ) : loading && list.length === 0 ? (
    <Spin />
  ) : list.length === 0 ? (
    <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
      Nothing hidden. Pick "Don't recommend" on a card to hide it here.
    </Typography.Paragraph>
  ) : (
    <List
      size="small"
      dataSource={list}
      rowKey={(d) => `${d.mediaType}-${d.mediaId}`}
      renderItem={(d) => {
        const label = mediaLabel(d.title, d.mediaId);
        return (
          <List.Item
            actions={[
              <Button
                key="show"
                size="small"
                aria-label={`Show again: ${label}`}
                onClick={() => { void onShowAgain(d.mediaId, d.mediaType, d.title); }}
              >
                Show again
              </Button>,
            ]}
          >
            <span>{label}</span>{" "}
            <Tag style={{ marginInlineStart: 8 }}>{d.mediaType === "movie" ? "Movie" : "TV"}</Tag>
          </List.Item>
        );
      }}
    />
  );

  return (
    <Collapse
      ghost
      style={{ marginTop: 32 }}
      activeKey={open ? ["hidden"] : []}
      onChange={(keys) => {
        const next = (Array.isArray(keys) ? keys : [keys]).includes("hidden");
        setOpen(next);
        if (next) request();
      }}
      items={[{ key: "hidden", label: "Hidden from For You", children: body }]}
    />
  );
}
