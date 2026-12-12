import type { ReactNode } from "react";
import { Row, Col } from "antd";
import { useGridKeys } from "../hooks/useGridKeys";

interface ColSpan {
  xs?: number;
  sm?: number;
  md?: number;
  lg?: number;
}

const DEFAULT_COL_SPAN: Required<ColSpan> = { xs: 12, sm: 8, md: 6, lg: 4 };

interface Props<T> {
  items: T[];
  keyFn: (item: T) => string;
  renderCard: (item: T) => ReactNode;
  colSpan?: ColSpan;
  /** Names the grid as a region ("Movie results"), for pages whose grid is
   *  their main content without a labelled section around it. */
  label?: string;
}

/** The poster-card grid of the browse, search, People and library pages, with
 *  the keyboard grid keys (`useGridKeys`) on every one. */
function MediaGrid<T>({ items, keyFn, renderCard, colSpan, label }: Props<T>) {
  const span = { ...DEFAULT_COL_SPAN, ...colSpan };
  const onGridKeyDown = useGridKeys();
  return (
    <Row gutter={[16, 20]} onKeyDown={onGridKeyDown} role={label ? "region" : undefined} aria-label={label}>
      {items.map((item) => (
        <Col key={keyFn(item)} xs={span.xs} sm={span.sm} md={span.md} lg={span.lg}>
          {renderCard(item)}
        </Col>
      ))}
    </Row>
  );
}

export default MediaGrid;
