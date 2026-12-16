import type { CSSProperties, ReactNode } from "react";
import { Tag } from "antd";
import { ON_SCORE_TEXT } from "../constants/ui";
import { ratingColor } from "../utils/colors";

/**
 * A TMDB score on its rating color. The fill and the text color belong
 * together: antd's own white text is unreadable on these colors.
 */
export function ScoreTag({ score, style, children }: { score: number; style?: CSSProperties; children: ReactNode }) {
  return <Tag color={ratingColor(score)} style={{ margin: 0, color: ON_SCORE_TEXT, ...style }}>{children}</Tag>;
}
