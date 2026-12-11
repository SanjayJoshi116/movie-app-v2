import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Badge, Button, Dropdown, Typography, Empty, Tooltip } from "antd";
import type { DropdownProps } from "antd";
import { BellOutlined, EyeInvisibleOutlined } from "@ant-design/icons";
import { useNotifications } from "../hooks/useNotifications";
import { useMuteActions } from "../context/MutedTitlesContext";
import { useMuteTitle } from "../hooks/useMuteTitle";
import { mediaLabel } from "../utils/mediaLabel";
import type { NewReleaseNotification } from "../api/userApi";
import { PosterPlaceholder } from "./PosterPlaceholder";
import CardLink from "./CardLink";
import { POSTER_THUMB_URL } from "../constants/ui";
import { formatDateDMY } from "../utils/formatDate";
import { FONT_SIZE } from "../constants/typography";

/** The item's second line. Show news names episodes by number only, never by title. */
function itemLine(item: NewReleaseNotification): string {
  if (item.kind === "episode") return `S${item.season}E${item.episode} is out · ${formatDateDMY(item.releaseDate)}`;
  if (item.kind === "season") return `Season ${item.season} starts ${formatDateDMY(item.releaseDate)}`;
  return `New from ${item.personName}${item.role ? ` · ${item.role}` : ""} · ${formatDateDMY(item.releaseDate)}`;
}

const THUMB_STYLE = { width: 32, height: 48, aspectRatio: "2 / 3", borderRadius: 4, flexShrink: 0, objectFit: "cover" as const };

interface Props {
  buttonClassName?: string;
  // Chosen by the host, not by viewport width: the sidebar bell sits at the
  // screen's left edge, the bottom-nav bell near the middle of a phone bar.
  placement?: DropdownProps["placement"];
  // antd measures overflow against the popup container, not the viewport. In
  // the 64px sidebar rail that makes it flip topLeft to right-aligned, pushing
  // the popup off the left edge, so the sidebar turns the adjustment off.
  autoAdjustOverflow?: boolean;
}

function NotificationBell({ buttonClassName, placement = "topLeft", autoAdjustOverflow = true }: Props) {
  const navigate = useNavigate();
  const { items: polled, unreadCount, hasError, markSeen } = useNotifications();
  const { isMuted } = useMuteActions();
  const { muteTitle } = useMuteTitle();
  // A title muted since the last poll leaves at once (its news too); the
  // refresh the mute starts then drops it on the server's side.
  const items = polled.filter((i) => !isMuted(i.id, i.type));
  const [open, setOpen] = useState(false);
  // Keys of items that were unread when the dropdown opened. Rendering bold
  // from this snapshot (and marking seen only on close) means the user actually
  // sees which items are new before the server forgets.
  const [unreadSnapshot, setUnreadSnapshot] = useState<Set<string>>(new Set());

  // A show can have a release item and news items at once: the kind and
  // numbers keep their keys apart, as the server's seen keys do.
  const itemKey = (item: (typeof items)[number]) =>
    `${item.kind}-${item.type}-${item.id}-${item.season ?? ""}-${item.episode ?? ""}`;

  const setOpenState = (visible: boolean) => {
    setOpen(visible);
    if (visible) {
      setUnreadSnapshot(new Set(items.filter((i) => i.isUnread).map(itemKey)));
    } else {
      if (unreadCount > 0 || unreadSnapshot.size > 0) markSeen();
      setUnreadSnapshot(new Set());
    }
  };

  const itemPath = (item: (typeof items)[number]) =>
    item.type === "movie" ? `/movie/${item.id}`
      // Show news opens the show on that season (the Episode Guide reads ?season).
      : item.kind !== "release" ? `/tv/${item.id}?season=${item.season}` : `/tv/${item.id}`;

  const openItem = (item: (typeof items)[number]) => {
    setOpenState(false);
    navigate(itemPath(item));
  };

  return (
    <Dropdown
      open={open}
      onOpenChange={setOpenState}
      trigger={["click"]}
      placement={placement}
      autoAdjustOverflow={autoAdjustOverflow}
      getPopupContainer={(triggerNode) => (triggerNode.parentElement as HTMLElement) ?? document.body}
      popupRender={() => (
        <div
          className="glass-overlay-card"
          style={{ width: "min(320px, calc(100vw - 32px))", maxHeight: 420, overflowY: "auto", padding: 8, borderRadius: 8 }}
        >
          <Typography.Text strong style={{ display: "block", padding: "4px 8px 8px" }}>
            New releases and show news
          </Typography.Text>
          {items.length === 0 ? (
            <Empty
              description={
                hasError ? (
                  <Typography.Text type="danger" style={{ fontSize: FONT_SIZE.caption }}>
                    Couldn't check for updates. Will retry automatically.
                  </Typography.Text>
                ) : (
                  "Nothing new in the last 30 days"
                )
              }
              style={{ padding: "24px 0" }}
            />
          ) : (
            items.map((item) => (
              // A real link: Ctrl/middle-click opens the title in a new tab. The
              // mute button sits beside it, since a button can't nest in a link.
              <div key={itemKey(item)} style={{ display: "flex", alignItems: "center" }}>
              <CardLink to={itemPath(item)} onNavigate={() => openItem(item)} style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", gap: 10, padding: 8, borderRadius: 6, alignItems: "center" }}>
                  {item.posterPath ? (
                    <img src={`${POSTER_THUMB_URL}${item.posterPath}`} alt="" style={THUMB_STYLE} />
                  ) : (
                    <PosterPlaceholder style={THUMB_STYLE} />
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <Typography.Text ellipsis style={{ display: "block", fontWeight: item.isUnread || unreadSnapshot.has(itemKey(item)) ? 700 : 400 }}>
                      {item.title}
                    </Typography.Text>
                    <Typography.Text type="secondary" style={{ fontSize: FONT_SIZE.caption, display: "block" }}>
                      {itemLine(item)}
                    </Typography.Text>
                  </div>
                </div>
              </CardLink>
              <Tooltip title="Not interested">
                <Button
                  type="text"
                  size="small"
                  icon={<EyeInvisibleOutlined />}
                  aria-label={`Not interested: ${mediaLabel(item.title, item.id)}`}
                  onClick={() => { void muteTitle(item.id, item.type, item.title); }}
                />
              </Tooltip>
              </div>
            ))
          )}
        </div>
      )}
    >
      {/* Never over its own open list: on a phone the tap leaves the tooltip
          up, right where the list's first item opens. */}
      <Tooltip title="Notifications" open={open ? false : undefined}>
        <Badge count={unreadCount} size="small" offset={[-2, 2]} overflowCount={99}>
          <Button
            type="text"
            icon={<BellOutlined />}
            aria-label="Notifications"
            className={buttonClassName}
            style={buttonClassName ? undefined : { padding: "0 4px" }}
          />
        </Badge>
      </Tooltip>
    </Dropdown>
  );
}

export default NotificationBell;
