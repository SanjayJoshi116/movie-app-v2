import { useContext, useState } from "react";
import { Button, Checkbox, Modal, Typography } from "antd";
import { PauseCircleOutlined } from "@ant-design/icons";
import { AbandonedContext } from "../context/AbandonedContext";
import { WatchlistContext } from "../context/WatchlistContext";
import { useToast } from "../hooks/useToast";
import { getApiError } from "../utils/apiError";
import type { MediaType } from "../types";

interface Props {
  mediaId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
  /** A watched title is never offered the shelf (did-not-finish). */
  watched: boolean;
}

/**
 * The detail pages' "Didn't finish" action (did-not-finish): puts the title on
 * the shelf, optionally taking it off the watchlist, or takes it back off.
 * Renders nothing without the shelf's provider (page tests).
 */
export function DidNotFinishButton({ mediaId, mediaType, title, posterPath, voteAverage, watched }: Props) {
  const shelf = useContext(AbandonedContext);
  const watchlist = useContext(WatchlistContext);
  const { showSuccess, showError } = useToast();
  const [open, setOpen] = useState(false);
  const [alsoWatchlist, setAlsoWatchlist] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);

  if (!shelf) return null;
  const onShelf = shelf.abandoned.some((a) => a.id === mediaId && a.type === mediaType);
  if (watched && !onShelf) return null;
  const inWatchlist = watchlist?.isIn(mediaId, mediaType) ?? false;

  if (onShelf) {
    return (
      <Button
        icon={<PauseCircleOutlined />}
        loading={removing}
        onClick={async () => {
          setRemoving(true);
          try {
            await shelf.remove(mediaId, mediaType);
            showSuccess("Removed from Didn't finish");
          } catch (err) {
            showError(getApiError(err, "Failed to remove from Didn't finish."));
          } finally {
            setRemoving(false);
          }
        }}
      >
        Remove from Didn't finish
      </Button>
    );
  }

  const confirm = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await shelf.add({ id: mediaId, type: mediaType, title, posterPath, voteAverage });
      if (inWatchlist && alsoWatchlist && watchlist) {
        try {
          await watchlist.remove(mediaId, mediaType);
        } catch (err) {
          showError(getApiError(err, "Added to Didn't finish, but it couldn't be removed from your watchlist."));
          setOpen(false);
          return;
        }
      }
      showSuccess(inWatchlist && alsoWatchlist ? "Added to Didn't finish and removed from your watchlist" : "Added to Didn't finish");
      setOpen(false);
    } catch (err) {
      showError(getApiError(err, "Failed to add to Didn't finish."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button icon={<PauseCircleOutlined />} onClick={() => { setAlsoWatchlist(true); setOpen(true); }}>
        Didn't finish
      </Button>
      <Modal
        title="Didn't finish"
        open={open}
        okText="Add to Didn't finish"
        onOk={confirm}
        confirmLoading={saving}
        // Held while saving, like the other write dialogs.
        onCancel={saving ? undefined : () => setOpen(false)}
        maskClosable={!saving}
        keyboard={!saving}
        closable={!saving}
        cancelButtonProps={{ disabled: saving }}
        width={420}
        style={{ maxWidth: "calc(100vw - 32px)" }}
      >
        <Typography.Paragraph>
          Put {title} on your Didn't finish shelf. It won't count as watched, and it won't be recommended to you again.
        </Typography.Paragraph>
        {inWatchlist && (
          <Checkbox checked={alsoWatchlist} disabled={saving} onChange={(e) => setAlsoWatchlist(e.target.checked)}>
            Also remove it from my watchlist
          </Checkbox>
        )}
      </Modal>
    </>
  );
}
