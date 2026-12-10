import { useState } from "react";
import { Select } from "antd";
import { useFollowedPeople } from "../hooks/useFollowedPeople";
import { useToast } from "../hooks/useToast";
import { getApiError } from "../utils/apiError";
import { FOLLOW_SCOPES, FOLLOW_SCOPE_LABELS, type FollowScope } from "../constants/followScopes";

const OPTIONS = FOLLOW_SCOPES.map((value) => ({ value, label: FOLLOW_SCOPE_LABELS[value] }));

interface Props {
  personId: number;
  /** The person's display name, for the control's accessible name. */
  label: string;
}

/**
 * Which of a followed person's work counts for the bell and "New from"
 * (follow-role-scopes). Renders nothing unless the person is followed. Shows
 * the stored scope only: a pick appears once the server accepted it, and a
 * failure leaves the previous one shown.
 */
export function FollowScopeSelect({ personId, label }: Props) {
  const { followed, setScope, loading, error } = useFollowedPeople();
  const { showSuccess, showError } = useToast();
  const [saving, setSaving] = useState(false);
  const entry = followed.find((f) => f.personId === personId);
  if (!entry) return null;

  return (
    // The cards that host it navigate on click; a pick (its dropdown is a
    // portal, whose events still bubble through React) must not.
    <span onClick={(e) => e.stopPropagation()}>
      <Select<FollowScope>
        size="small"
        value={entry.scope}
        options={OPTIONS}
        loading={saving}
        disabled={saving || loading || error}
        popupMatchSelectWidth={false}
        aria-label={`What counts from ${label}`}
        style={{ width: "100%", maxWidth: 190 }}
        onChange={async (scope) => {
          setSaving(true);
          try {
            await setScope(personId, scope);
            showSuccess(`${label}: ${FOLLOW_SCOPE_LABELS[scope]}`);
          } catch (err) {
            showError(getApiError(err, "Failed to change what counts from this person."));
          } finally {
            setSaving(false);
          }
        }}
      />
    </span>
  );
}
