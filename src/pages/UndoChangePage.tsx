import { Alert, Button, Result, Typography } from "antd";
import { useParams } from "react-router-dom";
import { undoAccountChange } from "../api/userApi";
import { AuthStage } from "../components/AuthStage";
import { LinkButton } from "../components/LinkButton";
import { useAuth } from "../context/AuthContext";
import { useLinkAction } from "../hooks/useLinkAction";
import { usePageTitle } from "../hooks/usePageTitle";

/**
 * /undo-change/:token (undo-account-change): the "this wasn't me" link from an
 * email-change or username-change notice. Loading the page changes nothing:
 * mail scanners fetch links, and this one signs the owner out everywhere, so
 * it runs only on the button. Public whether or not anyone is signed in. A tab
 * that is signed in is signed out once it succeeds: the answer never names the
 * account, and a tab on that account holds a session that just ended (its
 * "Go to sign in" would otherwise bounce off /login back into the app).
 */
export default function UndoChangePage() {
  usePageTitle("Secure Account");
  const { token } = useParams<{ token: string }>();
  const { user, logout } = useAuth();
  const { state, loading, error, run } = useLinkAction(
    () => undoAccountChange(token ?? ""),
    "Couldn't secure your account. Try again.",
    () => {
      if (user) logout();
    },
  );

  const signIn = (type: "primary" | "default") => (
    <LinkButton type={type} size="large" block to="/login">
      Go to sign in
    </LinkButton>
  );

  if (state === "done") {
    return (
      <AuthStage title="Account secured">
        <Result
          status="success"
          title="Your account is secured."
          subTitle="Every device was signed out. Look in this mailbox for a message with a link to set a new password."
          style={{ padding: 0 }}
          extra={signIn("primary")}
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
          subTitle={'It works once, for a limited time, and until the password is next changed. If you can\'t sign in, use "Forgot password?" on the sign-in page.'}
          style={{ padding: 0 }}
          extra={signIn("default")}
        />
      </AuthStage>
    );
  }

  return (
    <AuthStage title="This wasn't you?">
      <Typography.Paragraph>
        If you didn't change your account's email or username, someone else knows your password. Securing the account
        will:
      </Typography.Paragraph>
      <ul style={{ paddingLeft: 20, marginTop: 0 }}>
        <li>put this email address back on the account,</li>
        <li>replace the password with one nobody knows,</li>
        <li>sign every device out,</li>
        <li>and mail you a link to set a new password.</li>
      </ul>
      <Typography.Paragraph type="secondary">
        The username stays as it is now. If you made the change yourself, close this page.
      </Typography.Paragraph>
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      <Button type="primary" danger size="large" block loading={loading} onClick={run}>
        Secure my account
      </Button>
    </AuthStage>
  );
}
