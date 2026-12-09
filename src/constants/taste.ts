/**
 * A rating above this is "liked": it seeds recommendations (taste-seed).
 * Mirrors the backend's `LIKED_ABOVE` (`backend/userdata/models.py`).
 */
export const LIKED_ABOVE = 4;

export const isLiked = (rating: number): boolean => rating > LIKED_ABOVE;
