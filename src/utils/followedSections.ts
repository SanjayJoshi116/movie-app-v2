import type { PersonalizedRecSection } from "../api/userApi";

/** "New from" sections to show for an answer: a person the server couldn't look
 *  up this time (`unavailable`) keeps their section from `saved`, if they have
 *  one. Anyone missing from the answer (unfollowed, nothing new) is dropped. */
export function resolveFollowedSections(
  answer: PersonalizedRecSection[], saved: PersonalizedRecSection[] = [],
): PersonalizedRecSection[] {
  return answer.flatMap((s) => (s.unavailable ? saved.filter((old) => old.key === s.key) : [s]));
}
