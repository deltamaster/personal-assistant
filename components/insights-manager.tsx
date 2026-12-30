"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { OTS_FETCH_INIT, useOtsCache } from "@/lib/use-ots-cache";
import type { Insight, InsightInput, InsightStatus } from "@/lib/types/insight";

const inputClass =
  "mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-base";
const textareaClass = `${inputClass} min-h-40 font-mono text-sm leading-relaxed`;

type Filter = "all" | "draft" | "published";

function tagsToText(tags: string[] | string | undefined): string {
  if (Array.isArray(tags)) return tags.join(", ");
  return String(tags ?? "");
}

function parseTagInput(value: string): string[] {
  return value
    .split(/[,，]/)
    .map((tag) => tag.trim())
    .filter(Boolean);
}

async function readError(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => ({}));
  return typeof body.error === "string" ? body.error : fallback;
}

function statusBadge(status: InsightStatus) {
  return status === "published"
    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
    : "border-[var(--border)] text-[var(--muted)]";
}

function slugIsLocked(insight: Insight | null): boolean {
  if (!insight) return false;
  return Boolean(insight.published_at?.trim()) || insight.status === "published";
}

function InsightEditor({
  insight,
  onSaved,
  onDeleted,
  onCancel,
}: {
  insight: Insight | null;
  onSaved: () => Promise<void>;
  onDeleted: () => Promise<void>;
  onCancel: () => void;
}) {
  const isNew = insight == null;
  const slugLocked = slugIsLocked(insight);
  const [slug, setSlug] = useState(insight?.slug ?? "");
  const [titleZh, setTitleZh] = useState(insight?.title_zh ?? "");
  const [titleEn, setTitleEn] = useState(insight?.title_en ?? "");
  const [bodyZh, setBodyZh] = useState(insight?.body_zh ?? "");
  const [bodyEn, setBodyEn] = useState(insight?.body_en ?? "");
  const [tags, setTags] = useState(tagsToText(insight?.tags));
  const [status, setStatus] = useState<InsightStatus>(insight?.status ?? "draft");
  const [previewLang, setPreviewLang] = useState<"zh" | "en">("zh");
  const [previewHtml, setPreviewHtml] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSlug(insight?.slug ?? "");
    setTitleZh(insight?.title_zh ?? "");
    setTitleEn(insight?.title_en ?? "");
    setBodyZh(insight?.body_zh ?? "");
    setBodyEn(insight?.body_en ?? "");
    setTags(tagsToText(insight?.tags));
    setStatus(insight?.status ?? "draft");
    setError(null);
  }, [insight]);

  useEffect(() => {
    const markdown = previewLang === "en" ? bodyEn : bodyZh;
    const handle = window.setTimeout(() => {
      void (async () => {
        const res = await fetch("/api/insights/preview/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ markdown }),
        });
        if (!res.ok) return;
        const body = await res.json().catch(() => ({}));
        if (typeof body.html === "string") setPreviewHtml(body.html);
      })();
    }, 280);
    return () => window.clearTimeout(handle);
  }, [bodyZh, bodyEn, previewLang]);

  async function save(nextStatus: InsightStatus) {
    setBusy(true);
    setError(null);
    const payload: InsightInput = {
      title_zh: titleZh,
      title_en: titleEn,
      body_zh: bodyZh,
      body_en: bodyEn,
      tags: parseTagInput(tags),
      status: nextStatus,
    };
    if (!slugLocked) payload.slug = slug;
    const url = isNew ? "/api/insights/" : `/api/insights/${encodeURIComponent(insight.id)}/`;
    const res = await fetch(url, {
      method: isNew ? "POST" : "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setBusy(false);
    if (!res.ok) {
      setError(await readError(res, "Failed to save insight"));
      return;
    }
    setStatus(nextStatus);
    await onSaved();
  }

  async function remove() {
    if (!insight) return;
    const label = insight.title_zh || insight.title_en || insight.slug;
    if (!window.confirm(`Delete “${label}”? This removes it from the public site.`)) return;
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/insights/${encodeURIComponent(insight.id)}/`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) {
      setError(await readError(res, "Failed to delete insight"));
      return;
    }
    await onDeleted();
  }

  return (
    <form
      className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save(status);
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="font-medium">{isNew ? "New insight" : "Edit insight"}</h2>
        {!isNew && (
          <span className={`rounded-full border px-2.5 py-0.5 text-xs ${statusBadge(status)}`}>
            {status === "published" ? "Published" : "Draft"}
          </span>
        )}
      </div>
      <label className="block text-sm">
        Slug *
        <input
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          required={!slugLocked}
          disabled={slugLocked || busy}
          placeholder="why-pay-per-use"
          className={`${inputClass} font-mono disabled:opacity-70`}
        />
        <span className="mt-1 block text-xs text-[var(--muted)]">
          {slugLocked
            ? "Lowercase letters, numbers, hyphens. The slug stays locked after the note has been published."
            : "Lowercase letters, numbers, hyphens. Required to publish. You can change the slug until this note is first published."}
        </span>
      </label>
      <div className="grid gap-3 lg:grid-cols-2">
        <label className="block text-sm">
          Title (中文)
          <input value={titleZh} onChange={(e) => setTitleZh(e.target.value)} className={inputClass} />
        </label>
        <label className="block text-sm">
          Title (English)
          <input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} className={inputClass} />
        </label>
      </div>
      <label className="block text-sm">
        Tags
        <input
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="sre, platform"
          className={inputClass}
        />
      </label>
      <div className="grid gap-3 lg:grid-cols-2">
        <label className="block text-sm">
          Body (中文, Markdown)
          <textarea value={bodyZh} onChange={(e) => setBodyZh(e.target.value)} className={textareaClass} />
        </label>
        <label className="block text-sm">
          Body (English, Markdown)
          <textarea value={bodyEn} onChange={(e) => setBodyEn(e.target.value)} className={textareaClass} />
        </label>
      </div>
      <div>
        <div className="mb-2 flex flex-wrap gap-2 text-sm">
          <span className="text-[var(--muted)]">Preview</span>
          {(["zh", "en"] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setPreviewLang(lang)}
              aria-pressed={previewLang === lang}
              className={`min-h-8 rounded-lg border px-2.5 text-xs ${
                previewLang === lang
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border)] text-[var(--muted)]"
              }`}
            >
              {lang === "zh" ? "中文" : "English"}
            </button>
          ))}
        </div>
        <div
          className="prose-insights min-h-24 rounded-lg border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-sm"
          dangerouslySetInnerHTML={{ __html: previewHtml || "<p class='text-[var(--muted)]'>Preview appears here.</p>" }}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className="min-h-10 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void save(status === "published" ? "draft" : "published")}
          className="min-h-10 rounded-lg border border-[var(--border)] px-4 py-2 text-sm"
        >
          {status === "published" ? "Unpublish" : "Publish"}
        </button>
        {!isNew && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void remove()}
            className="min-h-10 rounded-lg border border-red-900 px-4 py-2 text-sm text-red-300 hover:bg-red-950/40"
          >
            Delete
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="min-h-10 rounded-lg border border-[var(--border)] px-4 py-2 text-sm"
        >
          Close
        </button>
      </div>
    </form>
  );
}

export function InsightsManager() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [editingId, setEditingId] = useState<string | "new" | null>(null);

  const fetchInsights = useCallback(async (): Promise<Insight[]> => {
    const res = await fetch("/api/insights/", OTS_FETCH_INIT);
    if (!res.ok) throw new Error(await readError(res, `HTTP ${res.status}`));
    const body = await res.json();
    return Array.isArray(body.insights) ? body.insights : [];
  }, []);

  const { data, loading, error, refresh } = useOtsCache("insights", fetchInsights);
  const insights = useMemo(() => data ?? [], [data]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return insights.filter((insight) => {
      if (filter !== "all" && insight.status !== filter) return false;
      if (!q) return true;
      return (
        insight.slug.toLowerCase().includes(q) ||
        insight.title_zh.toLowerCase().includes(q) ||
        insight.title_en.toLowerCase().includes(q) ||
        insight.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [insights, query, filter]);

  const editing = editingId === "new" ? null : insights.find((row) => row.id === editingId) ?? null;

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 max-w-2xl flex-1 basis-72">
          <h1 className="page-title">洞见</h1>
          <p className="mt-1 text-[var(--muted)]">
            Public notes at{" "}
            <a
              className="text-[var(--accent)] underline underline-offset-2"
              href="https://www.huhansen.cn/insights/"
              target="_blank"
              rel="noreferrer"
            >
              www.huhansen.cn/insights
            </a>
            . Drafts stay off the public site. The slug is the pretty URL and can change until the note is first published.
          </p>
        </div>
        {editingId == null && (
          <button
            type="button"
            onClick={() => setEditingId("new")}
            className="min-h-10 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]"
          >
            New insight
          </button>
        )}
      </div>

      {editingId != null && (
        <InsightEditor
          insight={editingId === "new" ? null : editing}
          onSaved={async () => {
            await refresh();
            setEditingId(null);
          }}
          onDeleted={async () => {
            await refresh();
            setEditingId(null);
          }}
          onCancel={() => setEditingId(null)}
        />
      )}

      {loading && (
        <p role="status" className="text-[var(--muted)]">
          Loading…
        </p>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-red-800 bg-red-950/30 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {!loading && !error && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, slug, or tag"
            aria-label="Search title, slug, or tag"
            type="search"
            className="min-h-10 min-w-0 basis-full flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-base sm:basis-64"
          />
          {(
            [
              ["all", "All"],
              ["draft", "Draft"],
              ["published", "Published"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className={`min-h-10 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                filter === value
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--foreground)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {!loading && !error && insights.length === 0 && (
        <p className="text-[var(--muted)]">No insights yet. Use New insight to start. The public table starts empty.</p>
      )}
      {!loading && !error && insights.length > 0 && visible.length === 0 && (
        <p className="text-[var(--muted)]">No insights match this search or filter.</p>
      )}

      <ul className="space-y-2">
        {visible.map((insight) => (
          <li key={insight.id}>
            <button
              type="button"
              onClick={() => setEditingId(insight.id)}
              className="flex w-full min-w-0 flex-col gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-left transition-colors hover:bg-[var(--card-raised)] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold">
                  {insight.title_zh || insight.title_en || insight.slug}
                </h2>
                <p className="truncate font-mono text-xs text-[var(--muted)]">/insights/{insight.slug}/</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {insight.tags.map((tag) => (
                  <span key={tag} className="rounded-full border border-[var(--border)] px-2 py-0.5 text-xs text-[var(--muted)]">
                    {tag}
                  </span>
                ))}
                <span className={`rounded-full border px-2.5 py-0.5 text-xs ${statusBadge(insight.status)}`}>
                  {insight.status === "published" ? "Published" : "Draft"}
                </span>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
