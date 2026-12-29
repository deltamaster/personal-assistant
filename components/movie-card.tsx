import { NavIcon } from "@/components/nav-icons";
import type { Movie } from "@/lib/types/movie";

function starCount(rating: number): number {
  const n = Number(rating);
  if (Number.isNaN(n)) return 0;
  return Math.min(5, Math.max(0, Math.round(n)));
}

function Stars({ rating }: { rating: number }) {
  const n = starCount(rating);
  return (
    <span className="whitespace-nowrap text-amber-400" role="img" aria-label={`${n} stars`}>
      {"★".repeat(n)}
      <span className="text-[var(--border-strong)]">{"★".repeat(5 - n)}</span>
    </span>
  );
}

export function MovieCard({ movie }: { movie: Movie }) {
  const href = movie.movie_url ?? `https://movie.douban.com/subject/${movie.douban_subject_id}/`;

  return (
    <article className="group min-w-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] transition-colors hover:border-[var(--accent)] focus-within:border-[var(--accent)]">
      <a href={href} target="_blank" rel="noopener noreferrer" className="block h-full focus-visible:outline-offset-[-2px]">
        <div className="relative aspect-[2/3] overflow-hidden bg-[var(--card-raised)]">
          {movie.poster_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={movie.poster_url}
              alt={movie.title_primary}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div aria-hidden className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-sm text-[var(--muted)]">
              <NavIcon name="movies" className="size-7 text-[var(--border-strong)]" />
              {movie.title_primary}
            </div>
          )}
        </div>
        <div className="space-y-1 p-3">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug" title={movie.title_primary}>
            {movie.title_primary}
          </h3>
          {movie.title_alt && (
            <p className="truncate text-xs text-[var(--muted)]" title={movie.title_alt}>
              {movie.title_alt}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-x-2 pt-1 text-xs text-[var(--muted)]">
            <span className="tabular-nums">{movie.release_year ?? "—"}</span>
            <Stars rating={movie.user_rating} />
          </div>
          {movie.director && (
            <p className="truncate text-xs text-[var(--muted)]" title={movie.director}>
              {movie.director}
            </p>
          )}
          {movie.watched_date && (
            <p className="text-xs tabular-nums text-[var(--muted)]">Watched {movie.watched_date}</p>
          )}
        </div>
      </a>
    </article>
  );
}
