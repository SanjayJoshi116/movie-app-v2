import { Button } from "antd";
import { CheckOutlined, PlusOutlined } from "@ant-design/icons";
import { useFollowedCompanies } from "../hooks/useFollowedCompanies";
import { useToast } from "../hooks/useToast";
import { getApiError } from "../utils/apiError";
import { companyLabel } from "../utils/companyLabel";

/**
 * Follow / Following for a studio (follow-studios). Disabled while the
 * followed studios load or failed to load: "Follow" would claim "not
 * following". The state changes only once the server answered.
 */
export function CompanyFollowButton({ companyId, name, logoPath }: { companyId: number; name: string; logoPath: string | null }) {
  const { isFollowing, follow, unfollow, loading, error } = useFollowedCompanies();
  const { showSuccess, showError } = useToast();
  const following = isFollowing(companyId);
  const label = companyLabel(name, companyId);

  const onClick = async () => {
    try {
      if (following) {
        await unfollow(companyId);
        showSuccess(`Unfollowed ${label}`);
      } else {
        await follow(companyId, name, logoPath);
        showSuccess(`Following ${label}`);
      }
    } catch (err) {
      showError(getApiError(err, "Failed to update follow status."));
    }
  };

  return (
    <Button
      icon={following ? <CheckOutlined /> : <PlusOutlined />}
      type={following ? "default" : "primary"}
      disabled={loading || error}
      loading={loading}
      aria-label={loading ? "Loading follow status" : undefined}
      title={following ? `Unfollow ${label}` : undefined}
      onClick={onClick}
    >
      {loading ? "" : following ? "Following" : "Follow"}
    </Button>
  );
}
