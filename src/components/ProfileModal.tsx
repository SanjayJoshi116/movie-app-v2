import { useContext, useRef, useState, useEffect } from "react";
import { Modal, Form, Input, Button, Divider, Tag, Space, Popconfirm, Tabs, Avatar, Typography, Alert, Spin, theme } from "antd";
import {
  CheckCircleOutlined,
  DownloadOutlined,
  UploadOutlined,
  DeleteOutlined,
  UserOutlined,
  LockOutlined,
  DatabaseOutlined,
  ClearOutlined,
  ExclamationCircleOutlined,
  ImportOutlined,
  CloudUploadOutlined,
  ToolOutlined,
} from "@ant-design/icons";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../hooks/useToast";
import { useWatchlistContext } from "../context/WatchlistContext";
import { useWatchedContext } from "../context/WatchedContext";
import { useRatingsContext } from "../context/RatingsContext";
import { useListsContext } from "../context/useListsContext";
import { FollowedPeopleContext } from "../context/FollowedPeopleContext";
import { FollowedCompaniesContext } from "../context/FollowedCompaniesContext";
import { MyServicesContext } from "../context/MyServicesContext";
import { RewatchesContext } from "../context/RewatchesContext";
import { plural } from "../utils/plural";
import { AbandonedContext } from "../context/AbandonedContext";
import CSVUploadModal from "./CSVUploadModal";
import CSVImportAllModal from "./lists/CSVImportAllModal";
import ImdbImportModal from "./ImdbImportModal";
import TmdbImportModal from "./TmdbImportModal";
import TmdbPushModal from "./TmdbPushModal";
import PasswordStrengthMeter from "./PasswordStrengthMeter";
import { InfoTooltip } from "./InfoTooltip";
import { RegionSelect } from "./RegionSelect";
import { MyServicesPicker } from "./MyServicesPicker";
import { DevicesTab } from "./DevicesTab";
import { LibraryRepair } from "./LibraryRepair";
import { notifyEpisodeProgressChanged } from "../hooks/useEpisodeProgress";
import { notifyDismissedChanged } from "../hooks/useDismissedRecommendations";
import { notifyHiddenPeopleChanged } from "../hooks/useHiddenSuggestions";
import { MutedTitlesContext } from "../context/MutedTitlesContext";
import { downloadAllAsZip } from "../utils/export";
import {
  getTMDBAuthStatus, type TMDBAuthStatus, getTMDBRequestToken, disconnectTMDB, uploadAvatar, removeAvatar,
  getFollowedPeople, getRewatches, getFollowedCompanies, getAllEpisodeProgress, getMutedTitles, getDismissedRecommendations, getHiddenSuggestions, getMyServices, clearLibrary, deleteAccount, currentSessionGeneration, isCurrentSession,
  sendVerificationEmail,
  type ClearLibraryResult,
} from "../api/userApi";
import { SessionEndedError } from "../api/userApi";
import { getApiError } from "../utils/apiError";
import { FONT_SIZE } from "../constants/typography";
import { AVATAR_INITIALS_TEXT } from "../constants/ui";
import { avatarColor } from "../utils/colors";
import { getInitials } from "../utils/initials";
import { resolveAvatarUrl } from "../constants/media";

interface Props {
  open: boolean;
  onClose: () => void;
}

const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

/**
 * Everything inside the dialog. The Modal destroys it on close, so each opening
 * starts from the saved profile: no typed password, unsaved edit or form-store
 * value survives (rc-field-form merges a kept store over initialValues).
 */
/** Backup parts read at export time, named in the "couldn't load" message. */
const SOCIAL_PARTS = {
  followed: "followed people", progress: "episode progress", muted: "titles hidden from notifications",
  dismissed: "titles hidden from For You", studios: "followed studios", services: "streaming services",
  hiddenPeople: "people hidden from suggestions", rewatches: "rewatches",
};

/** "Removed 120 watched, 3 lists (14 items)…" from a clear's counts. */
function clearSummary(r: ClearLibraryResult): string {
  const parts = [
    r.watched && `${r.watched} watched`,
    r.rewatches && plural(r.rewatches, "rewatch", "rewatches"),
    r.watchlist && `${r.watchlist} on the watchlist`,
    r.ratings && `${r.ratings} ${r.ratings === 1 ? "rating" : "ratings"}`,
    r.lists && `${r.lists} ${r.lists === 1 ? "list" : "lists"} (${r.listItems} ${r.listItems === 1 ? "item" : "items"})`,
    r.followed && `${r.followed} followed ${r.followed === 1 ? "person" : "people"}`,
    r.followedStudios && `${r.followedStudios} followed ${r.followedStudios === 1 ? "studio" : "studios"}`,
    r.services && `${r.services} streaming ${r.services === 1 ? "service" : "services"}`,
    r.episodeProgress && `episode progress for ${r.episodeProgress} ${r.episodeProgress === 1 ? "show" : "shows"}`,
    r.didntFinish && `${r.didntFinish} from Didn't finish`,
    r.muted && `${r.muted} hidden from notifications`,
    r.dismissed && `${r.dismissed} hidden from For You`,
    r.hiddenPeople && `${r.hiddenPeople} hidden from suggestions`,
  ].filter(Boolean);
  return parts.length ? `Library cleared: removed ${parts.join(", ")}.` : "Your library was already empty.";
}

function ProfileModalBody({ onClose, onBusyChange }: { onClose: () => void; onBusyChange: (busy: boolean) => void }) {
  const { user, updateProfile, setUserData, logout } = useAuth();
  const { showSuccess, showError } = useToast();
  const watchlistCtx = useWatchlistContext();
  const watchedCtx = useWatchedContext();
  const ratingsCtx = useRatingsContext();
  const listsCtx = useListsContext();
  const { token } = theme.useToken();
  const [loading, setLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [clearLoading, setClearLoading] = useState(false);
  const [clearPassword, setClearPassword] = useState("");
  // Straight from the context, like the import dialog: useFollowedPeople()
  // would start the provider's lazy fetch on every Profile open.
  const reloadFollowed = useContext(FollowedPeopleContext)?.reload;
  const reloadFollowedStudios = useContext(FollowedCompaniesContext)?.reload;
  const reloadServices = useContext(MyServicesContext)?.retry;
  const reloadRewatches = useContext(RewatchesContext)?.quietReload;
  // Read without starting the lazy list fetch; reload refetches only if it was shown.
  const reloadMuted = useContext(MutedTitlesContext)?.reload;
  // Read directly: this dialog's tests render without the shelf's provider.
  const abandonedCtx = useContext(AbandonedContext);
  const [csvOpen, setCsvOpen] = useState(false);
  const [importAllOpen, setImportAllOpen] = useState(false);
  const [imdbOpen, setImdbOpen] = useState(false);
  const [tmdbImportOpen, setTmdbImportOpen] = useState(false);
  const [tmdbPushOpen, setTmdbPushOpen] = useState(false);
  const [verifySending, setVerifySending] = useState(false);
  // undefined = still checking, null = the check failed: until it answers,
  // neither "connected" nor "not connected" is known.
  const [tmdbStatus, setTmdbStatus] = useState<TMDBAuthStatus | null | undefined>(undefined);
  const [tmdbStatusRetry, setTmdbStatusRetry] = useState(0);
  const [tmdbLoading, setTmdbLoading] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [avatarLoading, setAvatarLoading] = useState(false);
  // An import opened from here holds this dialog too (fix-components-sweep-f4).
  const [importBusy, setImportBusy] = useState(false);
  // A device sign-out holds it as well (signed-in-devices).
  const [devicesBusy, setDevicesBusy] = useState(false);
  // And a library repair (library-repair).
  const [repairBusy, setRepairBusy] = useState(false);
  const otherBusy = loading || deleteLoading || clearLoading || avatarLoading || tmdbLoading || importBusy || devicesBusy;
  const busy = otherBusy || repairBusy;
  useEffect(() => {
    onBusyChange(busy);
    return () => onBusyChange(false);
  }, [busy, onBusyChange]);
  const [newPassword, setNewPassword] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportBlocked, setExportBlocked] = useState<string[] | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [form] = Form.useForm();

  useEffect(() => {
    getTMDBAuthStatus()
      .then((res) => setTmdbStatus(res.data))
      .catch(() => setTmdbStatus(null));
  }, [tmdbStatusRetry]);

  // A backup is only as complete as what loaded: exporting a failed or
  // still-loading part would silently write a file without it.
  const libraryParts = [
    { label: "watchlist", ctx: watchlistCtx, reload: watchlistCtx.reload },
    { label: "watched history", ctx: watchedCtx, reload: watchedCtx.reload },
    { label: "ratings", ctx: ratingsCtx, reload: ratingsCtx.reload },
    { label: "lists", ctx: listsCtx, reload: listsCtx.reloadLists },
    ...(abandonedCtx ? [{ label: "Didn't finish shelf", ctx: abandonedCtx, reload: abandonedCtx.reload }] : []),
  ];
  const libraryLoading = libraryParts.some((p) => p.ctx.isLoading);

  const handleExportAll = async () => {
    if (libraryLoading) return;
    const failed = libraryParts.filter((p) => p.ctx.error != null).map((p) => p.label);
    if (failed.length > 0) {
      setExportBlocked(failed);
      return;
    }
    setExportBlocked(null);
    setExporting(true);
    try {
      // Follows and episode progress have no always-loaded context (the
      // followed-people provider is lazy on purpose): read them now, and
      // refuse to write a backup without them, like the parts above.
      const [followed, progress, muted, dismissed, studios, services, hiddenPeople, rewatches] = await Promise.allSettled([
        getFollowedPeople(), getAllEpisodeProgress(), getMutedTitles(), getDismissedRecommendations(),
        getFollowedCompanies(), getMyServices(), getHiddenSuggestions(), getRewatches(),
      ]);
      const socialFailed = [
        ...(followed.status === "rejected" ? [SOCIAL_PARTS.followed] : []),
        ...(progress.status === "rejected" ? [SOCIAL_PARTS.progress] : []),
        ...(muted.status === "rejected" ? [SOCIAL_PARTS.muted] : []),
        ...(dismissed.status === "rejected" ? [SOCIAL_PARTS.dismissed] : []),
        ...(studios.status === "rejected" ? [SOCIAL_PARTS.studios] : []),
        ...(services.status === "rejected" ? [SOCIAL_PARTS.services] : []),
        ...(hiddenPeople.status === "rejected" ? [SOCIAL_PARTS.hiddenPeople] : []),
        ...(rewatches.status === "rejected" ? [SOCIAL_PARTS.rewatches] : []),
      ];
      // Spelled out per part (not socialFailed.length) so TS narrows each to fulfilled.
      if (
        followed.status === "rejected" || progress.status === "rejected" || muted.status === "rejected"
        || dismissed.status === "rejected" || studios.status === "rejected" || services.status === "rejected"
        || hiddenPeople.status === "rejected" || rewatches.status === "rejected"
      ) {
        setExportBlocked(socialFailed);
        return;
      }
      await downloadAllAsZip(
        watchlistCtx.watchlist,
        watchedCtx.watchedList,
        Object.values(ratingsCtx.ratings),
        listsCtx.lists,
        {
          followed: followed.value.map((p) => ({
            personId: p.personId, name: p.name, profilePath: p.profilePath, followedAt: p.followedAt, scope: p.scope,
          })),
          episodeProgress: progress.value,
          abandoned: abandonedCtx?.abandoned ?? [],
          muted: muted.value.map((m) => ({
            mediaId: m.mediaId, mediaType: m.mediaType, title: m.title, mutedAt: m.mutedAt,
          })),
          dismissed: dismissed.value.map((d) => ({
            mediaId: d.mediaId, mediaType: d.mediaType, title: d.title, dismissedAt: d.dismissedAt,
          })),
          followedStudios: studios.value.map((c) => ({
            companyId: c.companyId, name: c.name, logoPath: c.logoPath, followedAt: c.followedAt,
          })),
          services: services.value.data,
          hiddenPeople: hiddenPeople.value.map((h) => ({ personId: h.personId, name: h.name, hiddenAt: h.hiddenAt })),
          rewatches: rewatches.value,
        },
      );
    } catch {
      showError("Couldn't create the backup file.");
    } finally {
      setExporting(false);
    }
  };

  const retryFailedParts = () => {
    const blockedOnSocial = exportBlocked?.some((name) => Object.values(SOCIAL_PARTS).includes(name));
    setExportBlocked(null);
    const failedParts = libraryParts.filter((p) => p.ctx.error != null);
    failedParts.forEach((p) => p.reload().catch(() => { /* recorded in that context's `error` */ }));
    // Follows/progress are read at export time, so trying again is exporting again.
    if (blockedOnSocial && failedParts.length === 0) handleExportAll();
  };

  const handleSubmit = async (values: {
    first_name: string;
    last_name: string;
    username: string;
    email: string;
    current_password?: string;
    new_password?: string;
    confirm_password?: string;
  }) => {
    const { confirm_password, ...payload } = values;
    // The backend requires the current password to change the email (it's
    // where reset links go) or the username (it's how you sign in); the form
    // always resubmits both, so compare.
    const emailChanged =
      (payload.email ?? "").trim().toLowerCase() !== (user?.email ?? "").toLowerCase();
    const usernameChanged = payload.username !== user?.username;
    if (!payload.new_password) {
      delete payload.new_password;
      if (!emailChanged && !usernameChanged) delete payload.current_password;
    }
    setLoading(true);
    try {
      await updateProfile(payload);
      showSuccess("Profile updated successfully.");
      onClose();
    } catch (err) {
      if (err instanceof SessionEndedError) return; // answered after a sign-out: nothing to report here
      showError(getApiError(err, "Failed to update profile."));
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleteLoading(true);
    try {
      await deleteAccount(deletePassword);
      showSuccess("Account deleted.");
      onClose();
      logout();
    } catch (err) {
      showError(getApiError(err, "Failed to delete account. Try again."));
      setDeletePassword("");
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleClearLibrary = async () => {
    const generation = currentSessionGeneration();
    setClearLoading(true);
    try {
      const { data } = await clearLibrary(clearPassword);
      if (!isCurrentSession(generation)) return;
      setClearPassword("");
      showSuccess(clearSummary(data));
      // Every part shows the empty library at once; a failed reload shows
      // through that context's own `error`.
      [...libraryParts.map((p) => p.reload()), reloadFollowed?.()].forEach((pending) =>
        pending?.catch(() => { /* recorded in that context's `error` */ }),
      );
      reloadMuted?.();
      reloadFollowedStudios?.();
      reloadServices?.();
      void reloadRewatches?.();
      notifyDismissedChanged("cleared");
      notifyHiddenPeopleChanged();
      notifyEpisodeProgressChanged();
    } catch (err) {
      if (!isCurrentSession(generation)) return;
      showError(getApiError(err, "Couldn't clear your library. Nothing was removed."));
      setClearPassword("");
    } finally {
      if (isCurrentSession(generation)) setClearLoading(false);
    }
  };

  const handleSendVerification = async () => {
    const generation = currentSessionGeneration();
    setVerifySending(true);
    try {
      await sendVerificationEmail();
      if (isCurrentSession(generation)) showSuccess("Confirmation link sent. Check your inbox.");
    } catch (err) {
      // The server's reason on a 400 or 429 ("already verified", the wait).
      if (isCurrentSession(generation)) {
        showError(getApiError(err, "Couldn't send the confirmation link. Try again."));
      }
    } finally {
      if (isCurrentSession(generation)) setVerifySending(false);
    }
  };

  const handleConnectTMDB = async () => {
    setTmdbLoading(true);
    try {
      const res = await getTMDBRequestToken(window.location.origin + "/tmdb-callback");
      window.location.href = res.data.redirect_url;
    } catch (err) {
      showError(getApiError(err, "Could not connect to TMDB. Try again."));
      setTmdbLoading(false);
    }
  };

  const handleDisconnectTMDB = async () => {
    setTmdbLoading(true);
    try {
      await disconnectTMDB();
      setTmdbStatus({ connected: false, needsReconnect: false });
      showSuccess("TMDB account disconnected.");
    } catch (err) {
      showError(getApiError(err, "Failed to disconnect TMDB."));
    } finally {
      setTmdbLoading(false);
    }
  };

  const handleAvatarPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      showError("Unsupported image type. Use JPEG, PNG, or WebP.");
      if (avatarInputRef.current) avatarInputRef.current.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      showError("Image must be smaller than 5MB.");
      if (avatarInputRef.current) avatarInputRef.current.value = "";
      return;
    }
    handleAvatarUpload(file);
  };

  const handleAvatarUpload = async (file: File) => {
    setAvatarLoading(true);
    try {
      const { data } = await uploadAvatar(file);
      if (setUserData(data)) showSuccess("Profile photo updated.");
    } catch (err) {
      showError(getApiError(err, "Failed to upload photo."));
    } finally {
      setAvatarLoading(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  const handleAvatarRemove = async () => {
    setAvatarLoading(true);
    try {
      const { data } = await removeAvatar();
      if (setUserData(data)) showSuccess("Profile photo removed.");
    } catch (err) {
      showError(getApiError(err, "Failed to remove photo."));
    } finally {
      setAvatarLoading(false);
    }
  };

  const sectionHeader = (icon: React.ReactNode, label: string) => (
    <Divider orientation="left" orientationMargin={0} style={{ margin: "0 0 14px" }}>
      <span style={{ fontSize: FONT_SIZE.emphasis, color: token.colorTextSecondary }}>
        {icon} {label}
      </span>
    </Divider>
  );

  const avatarUrl = resolveAvatarUrl(user?.avatar_url);

  const accountTab = (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 20 }}>
        <Avatar
          size={72}
          src={avatarUrl}
          style={{
            // Same fallback as the sidebar and bottom-nav avatars.
            backgroundColor: avatarUrl || !user ? undefined : avatarColor(user.username),
            color: AVATAR_INITIALS_TEXT,
            fontSize: FONT_SIZE.display,
            flexShrink: 0,
          }}
        >
          {!avatarUrl && user ? getInitials(user) : null}
        </Avatar>
        <Space direction="vertical" size={4}>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleAvatarPick}
            style={{ display: "none" }}
          />
          <Space size={8}>
            <Button size="small" icon={<UploadOutlined />} loading={avatarLoading} onClick={() => avatarInputRef.current?.click()}>
              Upload Photo
            </Button>
            {avatarUrl && (
              <Button size="small" danger icon={<DeleteOutlined />} loading={avatarLoading} onClick={handleAvatarRemove}>
                Remove
              </Button>
            )}
          </Space>
        </Space>
      </div>

      <Form
        form={form}
        layout="vertical"
        initialValues={{
          first_name: user?.first_name ?? "",
          last_name: user?.last_name ?? "",
          username: user?.username ?? "",
          email: user?.email ?? "",
        }}
        onFinish={handleSubmit}
      >
        {sectionHeader(<UserOutlined />, "Account Info")}

        <div style={{ display: "flex", gap: 10 }}>
          <Form.Item label="First Name" name="first_name" style={{ marginBottom: 12, flex: 1 }}>
            <Input placeholder="First name" />
          </Form.Item>
          <Form.Item label="Last Name" name="last_name" style={{ marginBottom: 12, flex: 1 }}>
            <Input placeholder="Last name" />
          </Form.Item>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          <Form.Item
            label="Username"
            name="username"
            rules={[{ required: true, message: "Required." }]}
            style={{ marginBottom: 12, flex: 1 }}
          >
            <Input />
          </Form.Item>
          <Form.Item
            label={
              <Space size={6}>
                Email
                {/* The saved address's state, not what is being typed. */}
                {user?.email &&
                  (user.email_verified ? (
                    <Tag color="success" style={{ margin: 0 }}>Verified</Tag>
                  ) : (
                    <Tag color="warning" style={{ margin: 0 }}>Unverified</Tag>
                  ))}
              </Space>
            }
            name="email"
            rules={[{ type: "email", message: "Invalid email." }]}
            style={{ marginBottom: 12, flex: 1 }}
            extra={
              user?.email && !user.email_verified ? (
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0 }}
                  loading={verifySending}
                  onClick={handleSendVerification}
                >
                  Send confirmation link again
                </Button>
              ) : undefined
            }
          >
            <Input />
          </Form.Item>
        </div>

        {sectionHeader(<LockOutlined />, "Change Password")}

        <Form.Item
          label="Current Password"
          name="current_password"
          extra="Required to change username, email or password"
          style={{ marginBottom: 12 }}
        >
          <Input.Password placeholder="Leave blank to keep current" autoComplete="current-password" />
        </Form.Item>

        <div style={{ display: "flex", gap: 10 }}>
          <Form.Item
            label={
              <span>
                New Password
                <InfoTooltip title="Use at least 8 characters, mixing upper/lowercase, numbers, and symbols for a stronger password." />
              </span>
            }
            name="new_password"
            rules={[
              {
                validator(_, value) {
                  if (!value || value.length >= 8) return Promise.resolve();
                  return Promise.reject(new Error("Min 8 characters."));
                },
              },
            ]}
            style={{ marginBottom: 4, flex: 1 }}
          >
            <Input.Password placeholder="New password" autoComplete="new-password" onChange={(e) => setNewPassword(e.target.value)} />
          </Form.Item>
          <Form.Item
            label="Confirm Password"
            name="confirm_password"
            dependencies={["new_password"]}
            rules={[
              ({ getFieldValue }) => ({
                validator(_, value) {
                  const np = getFieldValue("new_password");
                  if (!np || np === value) return Promise.resolve();
                  return Promise.reject(new Error("Passwords do not match."));
                },
              }),
            ]}
            style={{ marginBottom: 4, flex: 1 }}
          >
            <Input.Password placeholder="Confirm" autoComplete="new-password" />
          </Form.Item>
        </div>
        <PasswordStrengthMeter password={newPassword} />

        <Form.Item style={{ marginBottom: 0, marginTop: 12 }}>
          {/* Saving closes the dialog, which would hide a running repair. */}
          <Button type="primary" htmlType="submit" loading={loading} disabled={repairBusy} block>
            Save Changes
          </Button>
        </Form.Item>
      </Form>
    </>
  );

  const exportBlockedAlert = exportBlocked && (
    <Alert
      type="warning"
      showIcon
      message={`Couldn't load your ${exportBlocked.join(", ")}. The backup would be incomplete.`}
      action={<Button size="small" onClick={retryFailedParts}>Retry</Button>}
    />
  );

  const dataTab = (
    <>
      <Form layout="vertical">
        <RegionSelect />
        <MyServicesPicker />
      </Form>
      {sectionHeader(<DatabaseOutlined />, "Data")}
      <Space direction="vertical" style={{ width: "100%" }}>
        <Button block icon={<UploadOutlined />} onClick={() => setCsvOpen(true)}>
          Import Watched from CSV
        </Button>
        <Button block icon={<ImportOutlined />} onClick={() => setImdbOpen(true)}>
          Import from IMDb
        </Button>
        <Button block icon={<DownloadOutlined />} loading={libraryLoading || exporting} onClick={handleExportAll}>
          {libraryLoading ? "Loading library…" : "Export All Data (ZIP)"}
        </Button>
        {exportBlockedAlert}
        <Button block icon={<UploadOutlined />} onClick={() => setImportAllOpen(true)}>
          Import All from Backup
        </Button>
      </Space>
      <LibraryRepair
        header={sectionHeader(<ToolOutlined />, "Repair library")}
        disabled={otherBusy}
        onBusyChange={setRepairBusy}
      />

      <Divider style={{ margin: "20px 0 12px" }}>TMDB Account</Divider>
      {tmdbStatus === undefined ? (
        <Space size={8}>
          <Spin size="small" />
          <Typography.Text type="secondary">Checking TMDB connection…</Typography.Text>
        </Space>
      ) : tmdbStatus === null ? (
        <Typography.Text type="secondary">
          Couldn't check your TMDB connection.{" "}
          <Button type="link" size="small" style={{ padding: 0 }} onClick={() => { setTmdbStatus(undefined); setTmdbStatusRetry((n) => n + 1); }}>
            Retry
          </Button>
        </Typography.Text>
      ) : tmdbStatus.connected && tmdbStatus.needsReconnect ? (
        <Space direction="vertical" size={10} style={{ width: "100%" }}>
          <Tag icon={<ExclamationCircleOutlined />} color="warning" style={{ margin: 0, alignSelf: "flex-start" }}>
            Needs reconnecting
          </Tag>
          <Typography.Text type="secondary">
            TMDB stopped accepting this connection, so new ratings aren't reaching your TMDB account.
          </Typography.Text>
          <div style={{ display: "flex", gap: 8 }}>
            <Button type="primary" loading={tmdbLoading} onClick={handleConnectTMDB} style={{ flex: 1 }}>
              Reconnect TMDB
            </Button>
            <Button danger disabled={tmdbLoading} onClick={handleDisconnectTMDB}>
              Disconnect
            </Button>
          </div>
        </Space>
      ) : tmdbStatus.connected ? (
        <Space direction="vertical" size={10} style={{ width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <Tag icon={<CheckCircleOutlined />} color="success" style={{ margin: 0 }}>
              Connected
            </Tag>
            <Button size="small" danger loading={tmdbLoading} onClick={handleDisconnectTMDB}>
              Disconnect
            </Button>
          </div>
          {/* Only for a healthy connection: a marked one would be refused. */}
          <Button block icon={<ImportOutlined />} disabled={tmdbLoading} onClick={() => setTmdbImportOpen(true)}>
            Import from TMDB
          </Button>
          {/* tmdb-rating-push: ratings made before connecting, or while it needed reconnecting. */}
          <Button block icon={<CloudUploadOutlined />} disabled={tmdbLoading} onClick={() => setTmdbPushOpen(true)}>
            Send my ratings to TMDB
          </Button>
        </Space>
      ) : (
        <Button block loading={tmdbLoading} onClick={handleConnectTMDB}>
          Connect TMDB Account
        </Button>
      )}
    </>
  );

  const dangerText = { display: "block", marginBottom: 10 } as const;
  const dangerTab = (
    <>
      <Space direction="vertical" style={{ width: "100%", marginBottom: 20 }}>
        <Typography.Text type="secondary">
          Both actions below are permanent. A backup can bring your library back with Import All from Backup.
        </Typography.Text>
        <Button block icon={<DownloadOutlined />} loading={libraryLoading || exporting} onClick={handleExportAll}>
          {libraryLoading ? "Loading library…" : "Download a backup first"}
        </Button>
        {exportBlockedAlert}
      </Space>

      {sectionHeader(<ClearOutlined />, "Clear my library")}
      <Typography.Text type="secondary" style={dangerText}>
        Removes your watched history with its rewatches, watchlist, ratings, lists, Didn't finish shelf, followed people and
        studios, streaming services, episode progress, titles hidden from notifications or For You and people hidden
        from suggestions. Your account, profile, photo and TMDB connection stay.
      </Typography.Text>
      <Input.Password
        id="clear-library-password"
        aria-label="Password to clear your library"
        placeholder="Enter password to confirm"
        autoComplete="current-password"
        value={clearPassword}
        onChange={(e) => setClearPassword(e.target.value)}
        disabled={clearLoading}
        style={{ marginBottom: 8 }}
      />
      <Popconfirm
        title="Clear your whole library?"
        description={
          <div style={{ maxWidth: 280 }}>
            Your watched history with its rewatches, watchlist, ratings, lists, Didn't finish shelf, followed people and studios, streaming
            services, episode progress, titles hidden from notifications or For You and people hidden from suggestions
            are removed; your account stays. This cannot be undone. Ratings already sent to TMDB stay on TMDB.
          </div>
        }
        onConfirm={handleClearLibrary}
        okText="Clear Library"
        okType="danger"
        cancelText="Cancel"
        disabled={!clearPassword || busy}
      >
        <Button block danger icon={<ClearOutlined />} loading={clearLoading} disabled={!clearPassword || (busy && !clearLoading)}>
          Clear My Library
        </Button>
      </Popconfirm>

      <div style={{ height: 24 }} />
      {sectionHeader(<DeleteOutlined />, "Delete account")}
      <Typography.Text type="secondary" style={dangerText}>
        Deletes your account and everything in it.
      </Typography.Text>
      <Input.Password
        id="delete-account-password"
        aria-label="Password to delete your account"
        placeholder="Enter password to confirm"
        autoComplete="current-password"
        value={deletePassword}
        onChange={(e) => setDeletePassword(e.target.value)}
        style={{ marginBottom: 8 }}
      />
      <Popconfirm
        title="Delete your account?"
        description="This permanently deletes your account and all data. This cannot be undone."
        onConfirm={handleDeleteAccount}
        okText="Delete My Account"
        okType="danger"
        cancelText="Cancel"
        disabled={!deletePassword}
      >
        <Button block danger icon={<DeleteOutlined />} loading={deleteLoading} disabled={!deletePassword}>
          Delete Account
        </Button>
      </Popconfirm>
    </>
  );

  return (
    <>
      <Tabs
        className="profile-tabs"
        defaultActiveKey="account"
        items={[
          { key: "account", label: "Account", children: accountTab },
          { key: "data", label: "Data & TMDB", children: dataTab },
          { key: "devices", label: "Devices", children: <DevicesTab onBusyChange={setDevicesBusy} /> },
          { key: "danger", label: <span style={{ color: token.colorError }}>Danger Zone</span>, children: dangerTab },
        ]}
      />

      <CSVUploadModal open={csvOpen} onClose={() => setCsvOpen(false)} onBusyChange={setImportBusy} />
      <ImdbImportModal open={imdbOpen} onClose={() => setImdbOpen(false)} onBusyChange={setImportBusy} />
      <CSVImportAllModal open={importAllOpen} onClose={() => setImportAllOpen(false)} onBusyChange={setImportBusy} />
      <TmdbImportModal
        open={tmdbImportOpen}
        onClose={() => setTmdbImportOpen(false)}
        onBusyChange={setImportBusy}
        // A refused read marked the connection: show "Needs reconnecting" here.
        onConnectionRefused={() => setTmdbStatusRetry((n) => n + 1)}
      />
      <TmdbPushModal
        open={tmdbPushOpen}
        onClose={() => setTmdbPushOpen(false)}
        onBusyChange={setImportBusy}
        onConnectionRefused={() => setTmdbStatusRetry((n) => n + 1)}
      />
    </>
  );
}

const ProfileModal = ({ open, onClose }: Props) => {
  const [busy, setBusy] = useState(false);
  // While a save, photo change or deletion is in flight nothing closes the
  // dialog: its result has to land in front of the user, and closing it was
  // the way to sign out with a profile save still pending.
  return (
    <Modal
      title="Edit Profile"
      open={open}
      onCancel={busy ? undefined : onClose}
      maskClosable={!busy}
      keyboard={!busy}
      closable={!busy}
      footer={null}
      destroyOnHidden
    >
      <ProfileModalBody onClose={onClose} onBusyChange={setBusy} />
    </Modal>
  );
};

export default ProfileModal;
