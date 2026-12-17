import { useState } from "react";
import { Modal, Typography } from "antd";
import { DeleteOutlined } from "@ant-design/icons";
import { FONT_SIZE } from "../constants/typography";
import { useRewatches } from "../context/RewatchesContext";
import { useToast } from "../hooks/useToast";
import type { WatchedEntry } from "../types";
import type { RewatchDTO } from "../types/domain";
import { getApiError } from "../utils/apiError";
import { formatWatchedDate } from "../utils/formatDate";
import { viewingsNewestFirst } from "../utils/rewatchesByTitle";
import { ConfirmIconButton } from "./ConfirmIconButton";

interface Props {
  /** The title's stored watch. */
  watch: Pick<WatchedEntry, "id" | "type" | "watchedAt" | "watchedTz" | "platform">;
  /** The title, as shown (`mediaLabel`). */
  label: string;
  onClose: () => void;
}

/**
 * Every viewing of a title by day, newest first (rewatches): each on the day
 * of the zone it was logged in. A rewatch is removed here; the stored watch
 * only by unmarking the title. The earliest of them all is the first watch. Mounted only while open; holds while removing.
 */
export function ViewingsDialog({ watch, label, onClose }: Props) {
  const { rewatchesOf, remove } = useRewatches();
  const { showSuccess, showError } = useToast();
  const [removing, setRemoving] = useState(false);

  const viewings = viewingsNewestFirst(watch, rewatchesOf(watch.id, watch.type));

  const removeOne = async (rewatch: RewatchDTO) => {
    if (removing) return;
    setRemoving(true);
    try {
      await remove(rewatch);
      showSuccess("Viewing removed");
    } catch (err) {
      showError(getApiError(err, "Failed to remove the viewing."));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Modal
      title={`${label}: watched ${viewings.length}×`}
      open
      footer={null}
      onCancel={removing ? undefined : onClose}
      closable={!removing}
      maskClosable={!removing}
      keyboard={!removing}
      width={420}
      style={{ maxWidth: "calc(100vw - 32px)" }}
    >
      <ul className="viewings">
        {viewings.map((viewing, index) => {
          const rewatch = "mediaId" in viewing ? viewing : null;
          const day = formatWatchedDate(viewing.watchedAt, viewing.watchedTz);
          return (
            <li key={rewatch ? rewatch.id : "watch"}>
              <span>
                {day}
                {viewing.platform && <Typography.Text type="secondary"> on {viewing.platform}</Typography.Text>}
                {index === viewings.length - 1 && (
                  <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption }}> (first watch)</Typography.Text>
                )}
              </span>
              {rewatch && (
                <ConfirmIconButton
                  title="Remove this viewing?"
                  okText="Remove"
                  onConfirm={() => removeOne(rewatch)}
                  tooltip="Remove viewing"
                  ariaLabel={`Remove the viewing of ${day}`}
                  icon={<DeleteOutlined />}
                  danger
                />
              )}
            </li>
          );
        })}
      </ul>
      <Typography.Paragraph type="secondary" style={{ fontSize: FONT_SIZE.caption, margin: "12px 0 0" }}>
        Unmarking the title as watched removes every viewing.
      </Typography.Paragraph>
    </Modal>
  );
}
