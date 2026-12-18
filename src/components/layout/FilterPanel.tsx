import { useEffect, useState, type HTMLAttributes } from "react";
import { SORT_OPTIONS } from "../../constants/discover";
import {
  Drawer,
  Form,
  InputNumber,
  Select,
  Button,
  Space,
  Typography,
  Divider,
  Tag,
  Switch,
  theme,
} from "antd";
import type { FilterValues, SortOption } from "../../types";
import { useUIContext } from "../../context/UIContext";
import { useMyServices } from "../../hooks/useMyServices";
import { savedNone } from "../../utils/myServices";
import { movieGenres, tvGenres } from "../../constants/genres";
import { genresFor, type FilterValueField } from "../../utils/browseFilters";
import { FONT_SIZE } from "../../constants/typography";
import { ACCENT_COLOR } from "../../constants/ui";

const { CheckableTag } = Tag;

/** Makes a CheckableTag a button: antd renders a plain span, which the keyboard
 *  never reached (and its types don't list these props, hence the spread). */
const buttonProps = (toggle: () => void): Omit<HTMLAttributes<HTMLSpanElement>, "onChange"> => ({
  role: "button",
  tabIndex: 0,
  onKeyDown: (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault(); // Space would scroll the drawer
    if (!e.repeat) toggle();
  },
});

// TMDB lists announced titles a few years out; nothing is dated further.
const MAX_YEAR = new Date().getFullYear() + 5;

interface Language {
  code: string;
  name: string;
}

const LANGUAGES: Language[] = [
  { code: "en", name: "English" },
  { code: "fr", name: "French" },
  { code: "es", name: "Spanish" },
  { code: "de", name: "German" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "zh", name: "Chinese" },
  { code: "hi", name: "Hindi" },
  { code: "it", name: "Italian" },
  { code: "pt", name: "Portuguese" },
];


const DEFAULT_FILTERS: FilterValues = {
  yearFrom: "",
  yearTo: "",
  minRating: "",
  maxRating: "",
  language: "",
  minRuntime: "",
  maxRuntime: "",
  includeAdult: false,
  onMyServices: false,
};

interface Props {
  open: boolean;
  onClose: () => void;
  isMovie: boolean;
  /** Seeds the draft, so the panel matches the grid after a detail-page round trip. */
  appliedFilters: FilterValues | null;
  appliedSortBy: SortOption;
  appliedGenres: number[];
  onApply: (filters: FilterValues, sortBy: SortOption, genres: number[]) => void;
  onReset: () => void;
}

export function FilterPanel({ open, onClose, isMovie, appliedFilters, appliedSortBy, appliedGenres, onApply, onReset }: Props) {
  const { includeAdult, setIncludeAdult } = useUIContext();
  const { token } = theme.useToken();
  // Everything here is a draft until Apply, genre picks included: a chip that
  // applied on its own refetched the grid, then Apply fetched it again.
  const [filters, setFilters] = useState<FilterValues>(() => ({ ...DEFAULT_FILTERS, ...appliedFilters }));
  const [sortBy, setSortBy] = useState<SortOption>(appliedSortBy);
  // Only this media type's genres, as the grid sends them.
  const seedGenres = () => genresFor(isMovie ? "movie" : "tv", appliedGenres);
  const [draftGenres, setDraftGenres] = useState<number[]>(seedGenres);
  const [draftAdult, setDraftAdult] = useState(includeAdult);

  // Each opening starts from what's applied, so closing without Apply
  // discards the edits instead of showing them as if they were in effect.
  useEffect(() => {
    if (!open) return;
    setFilters({ ...DEFAULT_FILTERS, ...appliedFilters });
    setSortBy(appliedSortBy);
    setDraftGenres(seedGenres());
    setDraftAdult(includeAdult);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // my-services: with none saved there is nothing to filter by. A failed load
  // leaves the switch usable: the grid then says what went wrong.
  const myServices = useMyServices(open);
  const { loading: servicesLoading } = myServices;
  const noServices = savedNone(myServices);

  const set = (key: FilterValueField, val: string) =>
    setFilters((prev) => ({ ...prev, [key]: val }));

  const toggleDraftGenre = (id: number) =>
    setDraftGenres((prev) => (prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]));

  const handleApply = () => {
    // One handler, so React batches all three: the page re-renders once and
    // the grid sends one request for the new genres, adult setting and filters.
    // A range typed backwards (2020 → 1990) means 1990–2020.
    const { yearFrom, yearTo } = filters;
    const swapYears = yearFrom !== "" && yearTo !== "" && Number(yearFrom) > Number(yearTo);
    setIncludeAdult(draftAdult);
    onApply({ ...filters, ...(swapYears && { yearFrom: yearTo, yearTo: yearFrom }), includeAdult: draftAdult, onMyServices: filters.onMyServices && !noServices }, sortBy, draftGenres);
  };

  const handleReset = () => {
    setFilters(DEFAULT_FILTERS);
    setSortBy("popularity.desc");
    setDraftGenres([]);
    setDraftAdult(false);
    setIncludeAdult(false);
    onReset();
  };

  return (
    <Drawer
      title="Filter & Sort"
      placement="right"
      open={open}
      onClose={onClose}
      width="min(320px, 100vw)"
      footer={
        <Space style={{ justifyContent: "flex-end", width: "100%" }}>
          <Button onClick={handleReset}>Reset</Button>
          <Button type="primary" onClick={handleApply}>
            Apply Filters
          </Button>
        </Space>
      }
    >
      <Form layout="vertical" size="middle">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Typography.Text strong id="filter-services-label">On my services</Typography.Text>
          <Switch
            id="filter-services"
            aria-labelledby="filter-services-label"
            aria-describedby="filter-services-hint"
            checked={filters.onMyServices && !noServices}
            disabled={noServices}
            loading={servicesLoading}
            onChange={(on) => setFilters((prev) => ({ ...prev, onMyServices: on }))}
          />
        </div>
        <Typography.Text id="filter-services-hint" type="secondary" style={{ display: "block", fontSize: FONT_SIZE.caption, marginTop: 4 }}>
          {noServices
            ? "Add the services you have in Edit Profile, under Data & TMDB."
            : "Only titles that are on a service you have, in your region."}
        </Typography.Text>

        <Divider style={{ margin: "16px 0" }} />

        <Typography.Text strong>Year Range</Typography.Text>
        <div style={{ display: "flex", gap: 8, marginTop: 8, marginBottom: 16 }}>
          <Form.Item label="From" htmlFor="filter-year-from" style={{ flex: 1, marginBottom: 0 }}>
            <InputNumber
              id="filter-year-from"
              min={1900}
              max={MAX_YEAR}
              placeholder="e.g. 2010"
              value={filters.yearFrom ? Number(filters.yearFrom) : undefined}
              onChange={(v) => set("yearFrom", v?.toString() ?? "")}
              style={{ width: "100%" }}
            />
          </Form.Item>
          <Form.Item label="To" htmlFor="filter-year-to" style={{ flex: 1, marginBottom: 0 }}>
            <InputNumber
              id="filter-year-to"
              min={1900}
              max={MAX_YEAR}
              placeholder="e.g. 2024"
              value={filters.yearTo ? Number(filters.yearTo) : undefined}
              onChange={(v) => set("yearTo", v?.toString() ?? "")}
              style={{ width: "100%" }}
            />
          </Form.Item>
        </div>

        <Divider style={{ margin: "8px 0 16px" }} />

        <Form.Item label="Min TMDB Rating (0–10)" htmlFor="filter-min-rating" style={{ marginBottom: 16 }}>
          <InputNumber
            id="filter-min-rating"
            min={0}
            max={10}
            step={0.5}
            placeholder="e.g. 7"
            value={filters.minRating ? Number(filters.minRating) : undefined}
            onChange={(v) => set("minRating", v?.toString() ?? "")}
            style={{ width: "100%" }}
          />
        </Form.Item>

        <Form.Item label="Language" htmlFor="filter-language" style={{ marginBottom: 16 }}>
          <Select
            id="filter-language"
            placeholder="Any language"
            allowClear
            value={filters.language || undefined}
            onChange={(v) => set("language", v ?? "")}
            options={[
              { value: "", label: "Any" },
              ...LANGUAGES.map((l) => ({ value: l.code, label: l.name })),
            ]}
          />
        </Form.Item>

        {isMovie && (
          <>
            <Divider style={{ margin: "8px 0 16px" }} />
            <Typography.Text strong>Runtime (minutes)</Typography.Text>
            <div style={{ display: "flex", gap: 8, marginTop: 8, marginBottom: 16 }}>
              <Form.Item label="Min" htmlFor="filter-min-runtime" style={{ flex: 1, marginBottom: 0 }}>
                <InputNumber
                  id="filter-min-runtime"
                  min={0}
                  placeholder="e.g. 60"
                  value={filters.minRuntime ? Number(filters.minRuntime) : undefined}
                  onChange={(v) => set("minRuntime", v?.toString() ?? "")}
                  style={{ width: "100%" }}
                />
              </Form.Item>
              <Form.Item label="Max" htmlFor="filter-max-runtime" style={{ flex: 1, marginBottom: 0 }}>
                <InputNumber
                  id="filter-max-runtime"
                  min={0}
                  placeholder="e.g. 180"
                  value={filters.maxRuntime ? Number(filters.maxRuntime) : undefined}
                  onChange={(v) => set("maxRuntime", v?.toString() ?? "")}
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </div>
          </>
        )}

        <Divider style={{ margin: "8px 0 16px" }} />

        <Typography.Text strong>Genres</Typography.Text>
        <div
          role="group"
          aria-label="Genre filters"
          style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8, marginBottom: 16 }}
        >
          {(isMovie ? movieGenres : tvGenres).map((genre) => {
            const selected = draftGenres.includes(genre.id);
            return (
              <CheckableTag
                key={genre.id}
                checked={selected}
                onChange={() => toggleDraftGenre(genre.id)}
                {...buttonProps(() => toggleDraftGenre(genre.id))}
                aria-pressed={selected}
                style={{
                  fontSize: FONT_SIZE.caption,
                  padding: "4px 12px",
                  borderRadius: 50,
                  border: selected ? `1px solid ${ACCENT_COLOR}` : `1px solid ${token.colorBorder}`,
                  cursor: "pointer",
                }}
              >
                {genre.name}
              </CheckableTag>
            );
          })}
        </div>

        <Divider style={{ margin: "8px 0 16px" }} />

        <Form.Item label="Sort By" htmlFor="filter-sort" style={{ marginBottom: 16 }}>
          <Select
            id="filter-sort"
            value={sortBy}
            onChange={(v) => setSortBy(v as SortOption)}
            options={SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          />
        </Form.Item>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Typography.Text id="filter-adult-label">Include Adult Content</Typography.Text>
          <Switch
            id="filter-adult"
            aria-labelledby="filter-adult-label"
            checked={draftAdult}
            onChange={setDraftAdult}
          />
        </div>
      </Form>
    </Drawer>
  );
}
