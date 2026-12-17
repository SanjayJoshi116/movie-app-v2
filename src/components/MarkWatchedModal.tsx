import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Form, InputNumber, Select, Input, Spin, Segmented, DatePicker } from "antd";
import { fetchMovieDetails, fetchTVDetails } from "../api/tmdb";
import type {
  MediaType, TMDBMovieDetailResponse, TMDBProviderRegion, TMDBTVDetailResponse, TMDBWatchProviderResponse,
} from "../types";
import { objectOr } from "../utils/appended";
import { prefillRuntime } from "../utils/watchRuntime";
import { isUnpickableDay, watchedAtFor, WHEN_OPTIONS, type WatchedWhen } from "../utils/watchDate";
import { pickRegion } from "../utils/region";
import { useRegion } from "../hooks/useRegion";
import { useMyServices } from "../hooks/useMyServices";
import { useRegionProviders } from "../hooks/useRegionProviders";
import { platformNames } from "../utils/platformNames";

const OTHER_VALUE = "__other__";

interface Props {
  open: boolean;
  mediaId: number;
  mediaType: MediaType;
  /** Logging a later viewing of a watched title (rewatches), with the same fields. */
  rewatch?: boolean;
  onCancel: () => void;
  /** Saves; rejects on failure (after showing its own error), which keeps the
   *  dialog open with what was entered. The caller closes it on success. */
  onConfirm: (details: WatchDetails) => Promise<void>;
}

export interface WatchDetails {
  /** A past watch time (noon local of the picked day); absent = now. */
  watchedAt?: string;
  runtimeMinutes?: number;
  platform?: string;
  originalLanguage?: string;
  releaseYear?: number;
}

function yearOf(date: string | undefined): number | undefined {
  const y = Number(date?.slice(0, 4));
  return Number.isInteger(y) && y >= 1800 && y <= 3000 ? y : undefined;
}

export function MarkWatchedModal({ open, mediaId, mediaType, rewatch = false, onCancel, onConfirm }: Props) {
  const [form] = Form.useForm();
  const userRegion = useRegion();
  const [platform, setPlatform] = useState<string | undefined>(undefined);
  const watchedWhen = Form.useWatch<WatchedWhen | undefined>("watchedWhen", form);
  const [loading, setLoading] = useState(false);
  // A save in flight: the dialog can't close and a second confirm is ignored.
  const [saving, setSaving] = useState(false);
  // TMDB's providers by region for this title. The platform choices are
  // derived from it, so a region change while the dialog is open only
  // re-picks them: no refetch, and the entered runtime stays.
  const [providersByRegion, setProvidersByRegion] = useState<Record<string, unknown>>({});
  // Language/year ride along from the details request we already make for the
  // runtime, so Stats doesn't have to backfill them from TMDB later.
  const metaRef = useRef<Pick<WatchDetails, "originalLanguage" | "releaseYear">>({});

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setPlatform(undefined);
    setProvidersByRegion({});
    form.resetFields();
    metaRef.current = {};

    // One request: the same appended details call the detail page makes (so
    // usually a shared or cached hit), with `watch/providers` riding along.
    // A missing or malformed providers part only empties the platform list;
    // a failed request leaves the form usable with the "Other" choice.
    const request = mediaType === "movie" ? fetchMovieDetails(mediaId) : fetchTVDetails(mediaId);
    request
      .then(({ data }) => {
        if (cancelled) return;
        const date = mediaType === "movie"
          ? (data as TMDBMovieDetailResponse).release_date
          : (data as TMDBTVDetailResponse).first_air_date;
        metaRef.current = { originalLanguage: data.original_language || undefined, releaseYear: yearOf(date) };
        form.setFieldsValue({ runtimeMinutes: prefillRuntime(mediaType, data) });

        const providers = objectOr<TMDBWatchProviderResponse>(data["watch/providers"], { results: {} });
        setProvidersByRegion(objectOr<Record<string, unknown>>(providers.results, {}));
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [open, mediaId, mediaType, form]);

  // The user's services come first (my-services). Which of them the region has
  // is asked only when there are some; until it answers, or when it can't, only
  // the ones this title is on are known to be there.
  const { services: mine } = useMyServices(open);
  const { list: offered } = useRegionProviders(userRegion, open && mine.length > 0);

  const options = useMemo(() => {
    // The user's region, else the US.
    const region = objectOr<Partial<TMDBProviderRegion>>(pickRegion(providersByRegion, userRegion).data, {});
    return platformNames(region, mine, offered).map((name) => ({ label: name, value: name }));
  }, [providersByRegion, userRegion, mine, offered]);

  const handleOk = async () => {
    if (saving) return;
    const values = await form.validateFields().catch(() => null);
    if (!values) return;
    const resolvedPlatform = values.platform === OTHER_VALUE ? values.otherPlatform?.trim() : values.platform;
    const watchedAt = watchedAtFor(values.watchedWhen ?? "today", values.watchedDay);
    setSaving(true);
    try {
      await onConfirm({
        ...(watchedAt ? { watchedAt } : {}),
        runtimeMinutes: values.runtimeMinutes ?? undefined,
        platform: resolvedPlatform || undefined,
        ...metaRef.current,
      });
    } catch {
      // The caller showed the error; the dialog stays open as entered.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={rewatch ? "Log a Rewatch" : "Mark as Watched"}
      open={open}
      onOk={handleOk}
      // While saving nothing closes it: the result (or the error, with the
      // input kept) has to land in front of the user.
      onCancel={saving ? undefined : onCancel}
      maskClosable={!saving}
      keyboard={!saving}
      closable={!saving}
      cancelButtonProps={{ disabled: saving }}
      okText={rewatch ? "Log Rewatch" : "Mark Watched"}
      confirmLoading={loading || saving}
      destroyOnHidden
    >
      <Spin spinning={loading}>
        <Form form={form} layout="vertical" style={{ marginTop: 16 }} initialValues={{ watchedWhen: "today" }}>
          <Form.Item name="watchedWhen" label="Date watched">
            <Segmented<WatchedWhen> options={WHEN_OPTIONS} block />
          </Form.Item>
          {watchedWhen === "pick" && (
            <Form.Item
              name="watchedDay"
              label="Day"
              htmlFor="mark-watched-day"
              rules={[{ required: true, message: "Pick the day you watched it." }]}
            >
              <DatePicker
                id="mark-watched-day"
                format="DD-MM-YYYY"
                disabledDate={isUnpickableDay}
                style={{ width: "100%" }}
                placeholder="dd-mm-yyyy"
              />
            </Form.Item>
          )}
          <Form.Item name="runtimeMinutes" label="Runtime (minutes)">
            {/* Editable: a whole-series prefill is an estimate, and TMDB often has none. */}
            <InputNumber min={0} max={2147483647} precision={0} style={{ width: "100%" }} placeholder={loading ? "Fetching…" : "Minutes (optional)"} />
          </Form.Item>
          <Form.Item name="platform" label="Watched on (optional)">
            <Select
              allowClear
              placeholder="Select a platform"
              options={[...options, { label: "Other", value: OTHER_VALUE }]}
              onChange={setPlatform}
            />
          </Form.Item>
          {platform === OTHER_VALUE && (
            <Form.Item name="otherPlatform" label="Platform name">
              <Input placeholder="e.g. Blu-ray, Theater" maxLength={100} />
            </Form.Item>
          )}
        </Form>
      </Spin>
    </Modal>
  );
}
