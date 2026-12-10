/** Which of a followed person's work counts (follow-role-scopes): everything,
 *  acting, or directing and writing (Directing, Writing and Creator credits).
 *  Mirrors FollowedPerson.SCOPE_CHOICES in backend/userdata/models.py. */
export type FollowScope = "all" | "acting" | "directing_writing";
export const FOLLOW_SCOPES: readonly FollowScope[] = ["all", "acting", "directing_writing"];

/** How each scope is named in the app. */
export const FOLLOW_SCOPE_LABELS: Record<FollowScope, string> = {
  all: "Everything",
  acting: "Acting only",
  directing_writing: "Directing & writing",
};
