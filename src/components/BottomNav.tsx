import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Avatar, Badge, Button, Drawer, Divider, Tooltip } from "antd";
import {
  HomeOutlined,
  VideoCameraOutlined,
  PlaySquareOutlined,
  BookOutlined,
  EyeOutlined,
  EllipsisOutlined,
  FireOutlined,
  UserOutlined,
  BulbOutlined,
  CalendarOutlined,
  UnorderedListOutlined,
  LoginOutlined,
  LogoutOutlined,
  SearchOutlined,
  RightOutlined,
  BarChartOutlined,
  UserAddOutlined,
  FilterOutlined,
} from "@ant-design/icons";
import { useAppContext } from "../context/useAppContext";
import { useAuth } from "../context/AuthContext";
import SearchBox from "./SearchBox";
import ProfileModal from "./ProfileModal";
import NotificationBell from "./NotificationBell";
import { ThemeSegmented } from "./ThemeChoice";
import { FONT_SIZE } from "../constants/typography";
import { resolveAvatarUrl } from "../constants/media";
import { useFlashTooltip } from "../hooks/useFlashTooltip";
import { avatarColor } from "../utils/colors";
import { getInitials } from "../utils/initials";
import { ACCENT_COLOR, BADGE_STYLES, RATING_GOLD, ON_GOLD_TEXT, AVATAR_INITIALS_TEXT } from "../constants/ui";
import { navSection } from "../utils/navSection";
import { isPlainClick } from "./CardLink";

/** A bar button's class and color: the active one (or an open panel) in the
 *  accent, with a class forced colors outline (App.css). */
const navButton = (active: boolean) => ({
  className: active ? "bottom-nav-btn bottom-nav-btn-active" : "bottom-nav-btn",
  style: { color: active ? ACCENT_COLOR : undefined },
});

interface Props {
  isBrowsePage: boolean;
  showFilterPanel: boolean;
  onToggleFilterPanel: () => void;
}

// Same filter state as Sidebar's Filters button: the sidebar is hidden below
// 768px, so this is the only way to open FilterPanel on a phone.
const BottomNav = ({ isBrowsePage, showFilterPanel, onToggleFilterPanel }: Props) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { watchlist, watchedList } = useAppContext();
  const { user, isAuthenticated, logout } = useAuth();
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [flashKey, triggerFlash] = useFlashTooltip();

  useEffect(() => {
    setSearchOpen(false);
  }, [location.pathname]);

  const coreItems = [
    { path: "/movies", icon: <VideoCameraOutlined />, label: "Movies" },
    { path: "/tv", icon: <PlaySquareOutlined />, label: "TV" },
    { path: "/watchlist", icon: <BookOutlined />, label: "Watchlist", badge: watchlist.length },
  ];

  const moreItems = [
    // personal-home: the start page, first in the drawer (no core slot to spare).
    { path: "/home", icon: <HomeOutlined />, label: "Home" },
    { path: "/watched", icon: <EyeOutlined />, label: "Watched", badge: watchedList.length },
    { path: "/anime", icon: <FireOutlined />, label: "Anime" },
    { path: "/people", icon: <UserOutlined />, label: "People" },
    { path: "/recommendations", icon: <BulbOutlined />, label: "For You" },
    { path: "/calendar", icon: <CalendarOutlined />, label: "Calendar" },
    { path: "/lists", icon: <UnorderedListOutlined />, label: "My Lists" },
    { path: "/stats", icon: <BarChartOutlined />, label: "Stats" },
    { path: "/following", icon: <UserAddOutlined />, label: "Following" },
  ];

  const handleMoreNav = (path: string) => {
    setMoreOpen(false);
    navigate(path);
  };

  // The section the page belongs to (a list page is under My Lists).
  const activePath = navSection(location.pathname, [...coreItems, ...moreItems].map((item) => item.path));
  const isMoreActive = moreItems.some((item) => item.path === activePath);

  return (
    <>
      <nav className="app-bottom-nav" aria-label="Mobile navigation">
        {coreItems.map((item) => {
          const isActive = item.path === activePath;
          const btn = (
            <Tooltip key={item.path} title={item.label} placement="top" open={flashKey === item.path || undefined}>
              {/* A real link: Ctrl/middle-click opens a new tab; a plain click routes in-app. */}
              <Button
                type="text"
                icon={item.icon}
                href={item.path}
                onClick={(e) => {
                  triggerFlash(item.path);
                  if (!isPlainClick(e)) return;
                  e.preventDefault();
                  navigate(item.path);
                }}
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
                {...navButton(isActive)}
              />
            </Tooltip>
          );

          return item.badge != null && item.badge > 0 ? (
            <Badge key={item.path} count={item.badge} size="small" color={RATING_GOLD} styles={BADGE_STYLES} offset={[4, 0]} overflowCount={Infinity}>
              {btn}
            </Badge>
          ) : (
            btn
          );
        })}

        {isBrowsePage && (
          <Tooltip title="Filters" placement="top" open={flashKey === "filters" || undefined}>
            <Button
              type="text"
              icon={<FilterOutlined />}
              onClick={() => {
                triggerFlash("filters");
                onToggleFilterPanel();
              }}
              aria-label="Toggle filters"
              aria-expanded={showFilterPanel}
              {...navButton(showFilterPanel)}
            />
          </Tooltip>
        )}

        {isAuthenticated && <NotificationBell buttonClassName="bottom-nav-btn" placement="top" />}

        <Tooltip title="Search" placement="top" open={flashKey === "search" || undefined}>
          <Button
            type="text"
            icon={<SearchOutlined />}
            onClick={() => {
              triggerFlash("search");
              setSearchOpen(true);
            }}
            aria-label="Search"
            className="bottom-nav-btn"
          />
        </Tooltip>

        <Tooltip title="More" placement="top" open={flashKey === "more" || undefined}>
          <Button
            type="text"
            icon={<EllipsisOutlined />}
            onClick={() => {
              triggerFlash("more");
              setMoreOpen(true);
            }}
            aria-label="More navigation options"
            aria-expanded={moreOpen}
            {...navButton(isMoreActive)}
          />
        </Tooltip>
      </nav>

      <Drawer
        title="Search"
        placement="bottom"
        height="auto"
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        styles={{ body: { padding: "16px" } }}
      >
        <SearchBox id="mobile-search" />
      </Drawer>

      <Drawer
        title="More"
        placement="bottom"
        height="auto"
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        styles={{ body: { padding: "8px 0 16px" } }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", padding: "4px 8px" }}>
          {moreItems.map((item) => {
            const isActive = item.path === activePath;
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setMoreOpen(false)}
                aria-current={isActive ? "page" : undefined}
                className="bottom-nav-more-link"
                style={{
                  textDecoration: "none",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  height: 72,
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: isActive ? ACCENT_COLOR : "inherit",
                  fontWeight: isActive ? 600 : undefined,
                  borderRadius: 8,
                  position: "relative",
                }}
              >
                <span style={{ fontSize: 22, lineHeight: 1 }}>{item.icon}</span>
                <span style={{ fontSize: FONT_SIZE.caption }}>{item.label}</span>
                {item.badge != null && item.badge > 0 && (
                  <span style={{
                    position: "absolute",
                    top: 10,
                    right: "calc(50% - 22px)",
                    background: RATING_GOLD,
                    color: ON_GOLD_TEXT,
                    borderRadius: 10,
                    padding: "0 5px",
                    fontSize: FONT_SIZE.caption,
                    fontWeight: 700,
                    minWidth: 16,
                    textAlign: "center",
                    lineHeight: "16px",
                  }}>
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        <Divider style={{ margin: "4px 0" }} />

        {/* system-theme: phones have no sidebar, so the theme choice lives here. */}
        <ThemeSegmented />

        <Divider style={{ margin: "4px 0" }} />

        {isAuthenticated ? (
          <>
            <button
              style={{
                display: "flex",
                alignItems: "center",
                width: "100%",
                height: 48,
                padding: "0 16px",
                background: "none",
                border: "none",
                cursor: "pointer",
                color: "inherit",
              }}
              aria-label="Edit profile"
              onClick={() => {
                setMoreOpen(false);
                setProfileOpen(true);
              }}
            >
              <span style={{ width: 24, display: "flex", justifyContent: "center" }}>
                {user ? (
                  <Avatar
                    size={22}
                    src={resolveAvatarUrl(user.avatar_url)}
                    style={{
                      backgroundColor: user.avatar_url ? undefined : avatarColor(user.username),
                      color: AVATAR_INITIALS_TEXT,
                      fontWeight: 700,
                      fontSize: FONT_SIZE.caption,
                    }}
                  >
                    {!user.avatar_url && getInitials(user)}
                  </Avatar>
                ) : (
                  <UserOutlined style={{ fontSize: 16 }} />
                )}
              </span>
              <span style={{ marginLeft: 12, flex: 1, textAlign: "left", fontSize: FONT_SIZE.body }}>
                {user?.first_name && user?.last_name
                  ? `${user.first_name} ${user.last_name}`
                  : user?.username}
              </span>
              <RightOutlined style={{ fontSize: 12, opacity: 0.4 }} />
            </button>
            <button
              style={{
                display: "flex",
                alignItems: "center",
                width: "100%",
                height: 44,
                padding: "0 16px",
                background: "none",
                border: "none",
                cursor: "pointer",
                color: "inherit",
              }}
              aria-label="Sign out"
              onClick={() => {
                setMoreOpen(false);
                logout();
                navigate("/movies");
              }}
            >
              <span style={{ fontSize: 16, width: 20, display: "flex", justifyContent: "center" }}>
                <LogoutOutlined />
              </span>
              <span style={{ marginLeft: 12, fontSize: FONT_SIZE.body }}>Sign Out</span>
            </button>
          </>
        ) : (
          <button
            style={{
              display: "flex",
              alignItems: "center",
              width: "100%",
              height: 44,
              padding: "0 16px",
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "inherit",
            }}
            onClick={() => handleMoreNav("/login")}
          >
            <span style={{ fontSize: 16, width: 20, display: "flex", justifyContent: "center" }}>
              <LoginOutlined />
            </span>
            <span style={{ marginLeft: 12, fontSize: FONT_SIZE.body }}>Sign In</span>
          </button>
        )}
      </Drawer>

      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
};

export default BottomNav;
