import { Button, List, Typography, Spin, Tag } from "antd";
import { useMutedTitles } from "../context/MutedTitlesContext";
import { useMuteTitle } from "../hooks/useMuteTitle";
import { mediaLabel } from "../utils/mediaLabel";
import { LoadError } from "./LoadError";

/** The Following page's "Hidden from notifications" list (mute-notification-items). */
export function MutedTitlesSection() {
  const { muted, loading, error, retry } = useMutedTitles();
  const { unmuteTitle } = useMuteTitle();

  return (
    <section aria-labelledby="muted-titles-heading" style={{ marginTop: 32 }}>
      <Typography.Title level={4} id="muted-titles-heading" style={{ marginBottom: 8 }}>
        Hidden from notifications
      </Typography.Title>
      {error && muted.length === 0 ? (
        <LoadError title="Couldn't load the titles you've hidden" onRetry={retry} />
      ) : loading && muted.length === 0 ? (
        <Spin />
      ) : muted.length === 0 ? (
        <Typography.Paragraph type="secondary">
          Nothing hidden. Pick "Not interested" on a notification or a "New from" title to hide it here.
        </Typography.Paragraph>
      ) : (
        <List
          size="small"
          dataSource={muted}
          rowKey={(m) => `${m.mediaType}-${m.mediaId}`}
          renderItem={(m) => {
            const label = mediaLabel(m.title, m.mediaId);
            return (
              <List.Item
                actions={[
                  // Reversible (mute it again), so no confirm step.
                  <Button
                    key="unmute"
                    size="small"
                    aria-label={`Unmute: ${label}`}
                    onClick={() => { void unmuteTitle(m.mediaId, m.mediaType, m.title); }}
                  >
                    Unmute
                  </Button>,
                ]}
              >
                <span>{label}</span>{" "}
                <Tag style={{ marginInlineStart: 8 }}>{m.mediaType === "movie" ? "Movie" : "TV"}</Tag>
              </List.Item>
            );
          }}
        />
      )}
    </section>
  );
}
