import { Button, List, Typography } from "antd";
import { SessionEndedError } from "../api/userApi";
import type { HiddenPeople } from "../hooks/useHiddenSuggestions";
import { useToast } from "../hooks/useToast";
import { getApiError } from "../utils/apiError";
import { personLabel } from "../utils/personLabel";
import { LoadError } from "./LoadError";

/** The Following page's "Hidden from suggestions" list (follow-suggestions). */
export function HiddenPeopleSection({ hiddenPeople }: { hiddenPeople: HiddenPeople }) {
  const { hidden, error, retry, unhide } = hiddenPeople;
  const { showError, showSuccess } = useToast();

  const restore = async (personId: number, name: string) => {
    const label = personLabel(name, personId);
    try {
      await unhide(personId);
      showSuccess(`${label} can be suggested again`);
    } catch (err) {
      if (err instanceof SessionEndedError) return;
      showError(getApiError(err, "Failed to restore this person."));
    }
  };

  // Shown only with someone hidden or a failed load: an empty heading would
  // flash in and out while the list loads.
  if (!error && hidden.length === 0) return null;

  return (
    <section aria-labelledby="hidden-people-heading" style={{ marginTop: 32 }}>
      <Typography.Title level={4} id="hidden-people-heading" style={{ marginBottom: 8 }}>
        Hidden from suggestions
      </Typography.Title>
      {error && hidden.length === 0 ? (
        <LoadError title="Couldn't load the people you've hidden" onRetry={retry} />
      ) : (
        <List
          size="small"
          dataSource={hidden}
          rowKey={(h) => h.personId}
          renderItem={(h) => {
            const label = personLabel(h.name, h.personId);
            return (
              <List.Item
                actions={[
                  // Reversible (hide again), so no confirm step.
                  <Button
                    key="restore"
                    size="small"
                    aria-label={`Restore: ${label}`}
                    onClick={() => { void restore(h.personId, h.name); }}
                  >
                    Restore
                  </Button>,
                ]}
              >
                <span>{label}</span>
              </List.Item>
            );
          }}
        />
      )}
    </section>
  );
}
