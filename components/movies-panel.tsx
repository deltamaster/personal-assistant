"use client";

import { useState } from "react";
import type { MovieStats } from "@/lib/types/movie";

type YearBar = { key: string; count: number; label: string; title: string };

/** Collapse 50+ distinct release years into decade buckets for readability. */
function releaseYearBars(byYear: { year: number; count: number }[]): YearBar[] {
  if (byYear.length <= 20) {
    return byYear.map(({ year, count }) => ({
      key: String(year),
      count,
      label: String(year),
      title: `${year}: ${count} movies`,
    }));
  }

  const decades = new Map<number, number>();
  for (const { year, count } of byYear) {
    const decade = Math.floor(year / 10) * 10;
    decades.set(decade, (decades.get(decade) ?? 0) + count);
  }

  return Array.from(decades.entries())
    .sort(([a], [b]) => a - b)
    .map(([decade, count]) => ({
      key: String(decade),
      count,
      label: `${String(decade).slice(-2)}s`,
      title: `${decade}s: ${count} movies`,
    }));
}

export function MovieStatsPanel({ stats }: { stats: MovieStats }) {
  const byYear = stats.byYear ?? [];
  const directors = stats.directors ?? [];
  const fiveStar = stats.fiveStar ?? [];
  const yearBars = releaseYearBars(byYear);
  const maxYearCount = Math.max(...yearBars.map((y) => y.count), 1);
  const chartBarMaxPx = 72;
  const topDirectors = directors.slice(0, 8);
  const maxDirectorCount = Math.max(...topDirectors.map((d) => d.count), 1);

  return (
    <div className="grid min-w-0 gap-4 md:grid-cols-3">
      <div className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
        <p className="text-sm text-[var(--muted)]">Total watched</p>
        <p className="stat-value mt-1 text-2xl font-semibold sm:text-3xl">{stats.total}</p>
        <p className="mt-2 text-sm text-[var(--muted)]">
          {fiveStar.length} five-star picks
        </p>
      </div>

      <div className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 md:col-span-2">
        <h2 className="mb-3 text-sm font-medium text-[var(--muted)]">
          By release year{byYear.length > 20 ? " (by decade)" : ""}
        </h2>
        {yearBars.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No data yet</p>
        ) : (
          <div className="min-w-0 overflow-x-auto pb-1">
            <div
              className="flex h-24 min-w-full w-max items-end gap-1.5"
            >
              {yearBars.map(({ key, count, label, title }) => (
                <div
                  key={key}
                  className="flex min-w-9 flex-1 flex-col items-center gap-1"
                  role="img"
                  aria-label={title}
                >
                <div
                  className="w-full max-w-12 rounded-t bg-[var(--accent)]"
                  style={{
                    height: `${Math.max(count > 0 ? 4 : 0, Math.round((count / maxYearCount) * chartBarMaxPx))}px`,
                  }}
                  title={title}
                />
                <span className="shrink-0 text-xs text-[var(--muted)]">{label}</span>
              </div>
            ))}
            </div>
          </div>
        )}
      </div>

      <div className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 md:col-span-3">
        <h2 className="mb-3 text-sm font-medium text-[var(--muted)]">Top directors</h2>
        {topDirectors.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No data yet</p>
        ) : (
          <ul className="grid gap-x-10 gap-y-2.5 lg:grid-cols-2">
            {topDirectors.map(({ director, count, avgRating }) => (
              <li key={director} className="flex min-w-0 items-center gap-2 text-sm sm:gap-3">
                <span className="min-w-0 flex-1 truncate" title={director}>{director}</span>
                <div className="h-2 w-16 shrink-0 overflow-hidden rounded-full bg-[var(--border)] sm:w-32">
                  <div
                    className="h-full rounded-full bg-[var(--accent)]"
                    style={{ width: `${(count / maxDirectorCount) * 100}%` }}
                  />
                </div>
                <span className="min-w-[4.5rem] shrink-0 text-right text-xs tabular-nums text-[var(--muted)] sm:min-w-[5.5rem] sm:text-sm">
                  {count} · ★{avgRating.toFixed(1)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function AddMovieForm({ onAdded }: { onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const form = new FormData(e.currentTarget);
    const body = {
      douban_subject_id: String(form.get("douban_subject_id")),
      title_primary: String(form.get("title_primary")),
      title_alt: String(form.get("title_alt") || "") || undefined,
      user_rating: Number(form.get("user_rating")),
      watched_date: String(form.get("watched_date")),
      release_year: Number(form.get("release_year")) || undefined,
      director: String(form.get("director") || "") || undefined,
      actors: String(form.get("actors") || "") || undefined,
      poster_url: String(form.get("poster_url") || "") || undefined,
      genres: String(form.get("genres") || "") || undefined,
    };

    const res = await fetch("/api/movies/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    setLoading(false);

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Failed to add movie");
      return;
    }

    setOpen(false);
    onAdded();
    (e.target as HTMLFormElement).reset();
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg min-h-10 bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]"
      >
        Add movie
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
    >
      <h2 className="font-medium">Add movie</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          Douban ID *
          <input name="douban_subject_id" required className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm" placeholder="1292052" />
        </label>
        <label className="block text-sm">
          Title (中文) *
          <input name="title_primary" required className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm" />
        </label>
        <label className="block text-sm">
          Alt title
          <input name="title_alt" className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm" />
        </label>
        <label className="block text-sm">
          Watched date *
          <input name="watched_date" type="date" required className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm" />
        </label>
        <label className="block text-sm">
          Rating *
          <select name="user_rating" required defaultValue="4" className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm">
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>{n} stars</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Release year
          <input name="release_year" type="number" className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm" />
        </label>
        <label className="block text-sm sm:col-span-2">
          Director(s) — separate with &quot; / &quot;
          <input name="director" className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm" />
        </label>
        <label className="block text-sm sm:col-span-2">
          Actor(s) — separate with &quot; / &quot;
          <input name="actors" className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm" />
        </label>
        <label className="block text-sm sm:col-span-2">
          Poster URL
          <input name="poster_url" type="url" className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm" />
        </label>
        <label className="block text-sm sm:col-span-2">
          Genres — separate with &quot; / &quot;
          <input name="genres" className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm" />
        </label>
      </div>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={loading} className="rounded-lg min-h-10 bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50">
          {loading ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="min-h-10 rounded-lg border border-[var(--border)] px-4 py-2 text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}
