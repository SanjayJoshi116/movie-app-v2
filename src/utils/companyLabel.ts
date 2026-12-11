/** A studio's name for display: a restored follow or a bell item can carry a blank one (follow-studios). */
export function companyLabel(name: string | null | undefined, id: number): string {
  const trimmed = (name ?? "").trim();
  return trimmed || `Studio #${id}`;
}

