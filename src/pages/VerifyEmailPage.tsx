import { Alert, Button, Result, Typography } from "antd";
import { useParams } from "react-router-dom";
import { confirmEmail, currentSessionGeneration, getProfile, isCurrentSession } from "../api/userApi";
import { AuthStage } from "../components/AuthStage";
import { LinkButton } from "../components/LinkButton";
import { useAuth } from "../context/AuthContext";
import { useLinkAction } from "../hooks/useLinkAction";
import { usePageTitle } from "../hooks/usePageTitle";

/**
 * /verify-email/:token (verify-email). Loading the page verifies nothing:
 * mail scanners and link previews fetch URLs, so the address is confirmed
 * only when the button is pressed. Works signed in or out.
 */
export default function VerifyEmailPage() {
  usePageTitle("Confirm Email");
  const { token } = useParams<{ token: string }>();
  const { user, setUserData } = useAuth();
  /** A signed-in tab shows "Verified" in Edit Profile without a reload. Best
   *  effort: `setUserData` ignores a user that isn't this tab's account. */
  const refreshUser = async () => {
    if (!user) return;
    const generation = currentSessionGeneration();
    try {
      const { data } = await getProfile();
      if (isCurrentSession(generation)) setUserData(data);
    } catch {
      // The address is verified either way; the tag catches up on the next load.
    }
  };

  const { state, loading, error, run } = useLinkAction(
    () => confirmEmail(token ?? ""),
    "Couldn't confirm your email address. Try again.",
    () => void refreshUser(),
  );

  const leave = (type: "primary" | "default") => (
    <LinkButton type={type} size="large" block to={user ? "/movies" : "/login"}>
      {user ? "Back to CINE DB" : "Sign in"}
    </LinkButton>
  );

  if (state === "done") {
    return (
      <AuthStage title="Email confirmed">
        <Result
          status="success"
          title="Your email address is confirmed."
          style={{ padding: 0 }}
          extra={leave("primary")}
        />
      </AuthStage>
    );
  }

  if (state === "invalid" || !token) {
    return (
      <AuthStage title="Link not usable">
        <Result
          status="warning"
          title="This link is invalid or has expired."
          subTitle="Ask for a new one from Edit Profile, next to your email address."
          style={{ padding: 0 }}
          extra={leave("default")}
        />
      </AuthStage>
    );
  }

  return (
    <AuthStage title="Confirm your email">
      <Typography.Paragraph>
        Press the button to confirm that this email address belongs to your CINE DB account.
      </Typography.Paragraph>
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      <Button type="primary" size="large" block loading={loading} onClick={run}>
        Confirm this address
      </Button>
    </AuthStage>
  );
}
