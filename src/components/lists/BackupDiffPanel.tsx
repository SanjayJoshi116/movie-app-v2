import { useState } from "react";
import { Button, Checkbox, Collapse, Pagination, Space, Typography, theme } from "antd";
import { POSTER_THUMB_URL } from "../../constants/ui";
import { FONT_SIZE } from "../../constants/typography";
import { PosterPlaceholder } from "../PosterPlaceholder";
import type { BackupDiff, BackupPicks, MissingRow, SectionDiff, SectionKey } from "../../utils/backupDiff";

const { Text } = Typography;

/** Rows per page inside a section: a 20,000-title section stays light. */
const DIFF_PAGE_SIZE = 20;
const THUMB_WIDTH = 34;

function summary(s: SectionDiff, pickedCount: number): string {
  const parts = [
    s.missing.length === 0
      ? "nothing to restore"
      : `${pickedCount} of ${s.missing.length} to restore`,
  ];
  if (s.addedSinceCount > 0) parts.push(`${s.addedSinceCount} added since`);
  if (s.changed.length > 0) parts.push(`${s.changed.length} changed`);
  return parts.join(", ");
}

function Thumb({ row }: { row: MissingRow }) {
  if (row.mediaId === undefined) return null;
  const size = { width: THUMB_WIDTH, aspectRatio: "2 / 3", borderRadius: 4, flexShrink: 0 };
  return row.posterPath ? (
    <img src={`${POSTER_THUMB_URL}${row.posterPath}`} alt="" loading="lazy" style={{ ...size, objectFit: "cover" }} />
  ) : (
    <PosterPlaceholder aria-hidden style={size}>{null}</PosterPlaceholder>
  );
}

/** A page of `items` and the pager under them; both lists of a section use it,
 *  so a 20,000-row section mounts at most DIFF_PAGE_SIZE rows of each. */
function usePaged<T>(items: T[]) {
  const [page, setPage] = useState(1);
  const rows = items.slice((page - 1) * DIFF_PAGE_SIZE, page * DIFF_PAGE_SIZE);
  const pager = items.length > DIFF_PAGE_SIZE && (
    <Pagination
      size="small"
      simple
      current={page}
      pageSize={DIFF_PAGE_SIZE}
      total={items.length}
      onChange={setPage}
      style={{ marginTop: 8 }}
    />
  );
  return { rows, pager };
}

interface SectionProps {
  section: SectionDiff;
  picked: Set<string>;
  onChange: (next: Set<string>) => void;
}

function SectionBody({ section, picked, onChange }: SectionProps) {
  const { token } = theme.useToken();
  const missing = usePaged(section.missing);
  const changed = usePaged(section.changed);
  const toggle = (id: string, on: boolean) => {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    onChange(next);
  };

  return (
    <div>
      {section.missing.length > 0 && (
        <>
          <Space size={4} style={{ marginBottom: 8 }}>
            <Text type="secondary" style={{ fontSize: FONT_SIZE.caption }}>Pick:</Text>
            <Button
              size="small"
              type="link"
              aria-label={`Pick all in ${section.title}`}
              onClick={() => onChange(new Set(section.missing.map((r) => r.id)))}
            >
              All
            </Button>
            <Button
              size="small"
              type="link"
              aria-label={`Pick none in ${section.title}`}
              onClick={() => onChange(new Set())}
            >
              None
            </Button>
          </Space>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {missing.rows.map((row) => (
              <li key={row.id} style={{ padding: "4px 0", borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
                <Checkbox
                  checked={picked.has(row.id)}
                  onChange={(e) => toggle(row.id, e.target.checked)}
                  style={{ alignItems: "center", width: "100%" }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <Thumb row={row} />
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: FONT_SIZE.body, overflowWrap: "anywhere" }}>
                        {row.label}
                      </span>
                      {row.detail && (
                        <Text type="secondary" style={{ display: "block", fontSize: FONT_SIZE.caption }}>
                          {row.detail}
                        </Text>
                      )}
                    </span>
                  </span>
                </Checkbox>
              </li>
            ))}
          </ul>
          {missing.pager}
        </>
      )}
      {section.changed.length > 0 && (
        <div style={{ marginTop: section.missing.length > 0 ? 16 : 0 }}>
          <Text strong style={{ display: "block", fontSize: FONT_SIZE.body }}>Changed since the backup</Text>
          <Text type="secondary" style={{ display: "block", fontSize: FONT_SIZE.caption, marginBottom: 6 }}>
            A restore never replaces what you have now, so these stay as they are.
          </Text>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {changed.rows.map((c) => (
              <li key={c.id} style={{ padding: "4px 0", fontSize: FONT_SIZE.body, overflowWrap: "anywhere" }}>
                {c.label}
                <Text type="secondary" style={{ display: "block", fontSize: FONT_SIZE.caption }}>
                  In backup: {c.backupValue}. Now: {c.accountValue}.
                </Text>
              </li>
            ))}
          </ul>
          {changed.pager}
        </div>
      )}
      {section.missing.length === 0 && section.changed.length === 0 && (
        <Text type="secondary" style={{ fontSize: FONT_SIZE.body }}>
          Everything here is already in your library.
        </Text>
      )}
    </div>
  );
}

interface Props {
  diff: BackupDiff;
  picks: BackupPicks;
  /** Rows picked across every section (`pickedCount`). */
  pickedTotal: number;
  onPicksChange: (key: SectionKey, next: Set<string>) => void;
}

/** backup-diff: what a restore would bring back, per section, with a
 *  checkbox per row the account lacks. */
export function BackupDiffPanel({ diff, picks, pickedTotal, onPicksChange }: Props) {
  if (diff.sections.length === 0) return null;
  return (
    <div style={{ marginBottom: 16 }}>
      <Text style={{ display: "block", marginBottom: 8, fontSize: FONT_SIZE.body }}>
        {pickedTotal === 0
          ? "Nothing picked to restore."
          : `${pickedTotal} picked to restore. Uncheck anything you removed on purpose.`}
      </Text>
      <Collapse
        size="small"
        items={diff.sections.map((s) => {
          const picked = picks[s.key] ?? new Set<string>();
          return {
            key: s.key,
            label: (
              <span style={{ display: "flex", flexWrap: "wrap", columnGap: 8 }}>
                <span>{s.title}</span>
                <Text type="secondary" style={{ fontSize: FONT_SIZE.caption, alignSelf: "center" }}>
                  {summary(s, picked.size)}
                </Text>
              </span>
            ),
            children: <SectionBody section={s} picked={picked} onChange={(next) => onPicksChange(s.key, next)} />,
          };
        })}
      />
    </div>
  );
}
