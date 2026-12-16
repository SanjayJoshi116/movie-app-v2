/** A streaming service's name for display: a restored one can carry a blank name (my-services). */
export function serviceLabel({ providerId, name }: { providerId: number; name: string }): string {
  return name.trim() || `Service #${providerId}`;
}
