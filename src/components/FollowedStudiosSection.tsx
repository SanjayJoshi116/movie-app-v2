import { Button, List, Spin, Typography } from "antd";
import { Link } from "react-router-dom";
import { useFollowedCompanies } from "../hooks/useFollowedCompanies";
import { useToast } from "../hooks/useToast";
import { getApiError } from "../utils/apiError";
import { companyLabel } from "../utils/companyLabel";
import { LoadError } from "./LoadError";
import { LOGO_URL } from "../constants/ui";

/** The Following page's Studios list (follow-studios): newest follow first, each linking to its company page. */
export function FollowedStudiosSection() {
  const { followed, loading, error, retry, unfollow } = useFollowedCompanies();
  const { showSuccess, showError } = useToast();

  const onUnfollow = async (companyId: number, label: string) => {
    try {
      await unfollow(companyId);
      showSuccess(`Unfollowed ${label}`);
    } catch (err) {
      showError(getApiError(err, "Failed to update follow status."));
    }
  };

  return (
    <section aria-labelledby="followed-studios-heading" style={{ marginTop: 32 }}>
      <Typography.Title level={4} id="followed-studios-heading" style={{ marginBottom: 8 }}>
        Studios ({followed.length})
      </Typography.Title>
      {error ? (
        <LoadError title="Couldn't load the studios you follow" onRetry={retry} />
      ) : loading ? (
        <Spin />
      ) : followed.length === 0 ? (
        <Typography.Paragraph type="secondary">
          No studios yet. Open a studio from a movie or show's page and pick Follow to hear about what it produces.
        </Typography.Paragraph>
      ) : (
        <List
          size="small"
          dataSource={followed}
          rowKey={(c) => String(c.companyId)}
          renderItem={(c) => {
            const label = companyLabel(c.name, c.companyId);
            return (
              <List.Item
                actions={[
                  <Button key="unfollow" size="small" aria-label={`Unfollow ${label}`} onClick={() => { void onUnfollow(c.companyId, label); }}>
                    Unfollow
                  </Button>,
                ]}
              >
                <Link to={`/company/${c.companyId}`} style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                  {c.logoPath && <img src={`${LOGO_URL}${c.logoPath}`} alt="" className="studio-logo-sm" />}
                  <span>{label}</span>
                </Link>
              </List.Item>
            );
          }}
        />
      )}
      <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>
        The bell lists what a followed studio produced in the last 30 days.
      </Typography.Paragraph>
    </section>
  );
}
