import { useState } from "react";
import { Button } from "antd";
import { HistoryOutlined, RedoOutlined } from "@ant-design/icons";
import { useRewatches } from "../context/RewatchesContext";
import { useWatchedContext } from "../context/WatchedContext";
import type { MediaType } from "../types";
import { LogRewatchDialog } from "./LogRewatchDialog";
import { ViewingsDialog } from "./ViewingsDialog";

/** A failed rewatch load, said where the counts would be: their absence would
 *  read as "never rewatched". Renders nothing otherwise. */
export function RewatchesLoadError() {
  const { error, retry } = useRewatches(false);
  return error ? <Button danger onClick={retry}>Couldn't load your rewatches. Retry</Button> : null;
}

interface Props {
  mediaId: number;
  mediaType: MediaType;
  title: string;
}

/**
 * A watched title's rewatch actions on its page (rewatches): log one, and,
 * once there are some, "Watched 3×" opening the list of viewings. Render it
 * only for a watched title: a rewatch is refused for any other.
 */
export function RewatchControls({ mediaId, mediaType, title }: Props) {
  const { rewatchesOf } = useRewatches();
  const { watchedList } = useWatchedContext();
  const [open, setOpen] = useState<"log" | "viewings" | null>(null);
  const watch = watchedList.find((w) => w.id === mediaId && w.type === mediaType);
  const count = rewatchesOf(mediaId, mediaType).length;
  const close = () => setOpen(null);
  if (!watch) return null;

  return (
    <>
      <Button icon={<RedoOutlined />} onClick={() => setOpen("log")}>Log a rewatch</Button>
      {count > 0 && (
        <Button icon={<HistoryOutlined />} onClick={() => setOpen("viewings")}>Watched {count + 1}×</Button>
      )}
      <RewatchesLoadError />
      {open === "log" && <LogRewatchDialog mediaId={mediaId} mediaType={mediaType} onClose={close} />}
      {open === "viewings" && <ViewingsDialog watch={watch} label={title} onClose={close} />}
    </>
  );
}
