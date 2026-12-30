"use client";

import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { NavIcon, type NavIconName } from "@/components/nav-icons";

const modules: { href: string; label: string; desc: string; icon: NavIconName }[] = [
  { href: "/movies/", label: "Movies", desc: "Watch log & director stats", icon: "movies" },
  { href: "/portfolio/", label: "Portfolio", desc: "Holdings, risk & NAV", icon: "portfolio" },
  { href: "/travel/", label: "Travel", desc: "Visits, photos & journey stats", icon: "travel" },
  { href: "/songs/", label: "Songs", desc: "Public playlist, hidden rows & edits", icon: "songs" },
  { href: "/insights/", label: "Insights", desc: "Public 洞见 notes, drafts & publish", icon: "insights" },
];

export default function HomePage() {
  return (
    <AuthGuard>
      <div className="max-w-3xl">
        <h1 className="page-title">Personal Dashboard</h1>
        <p className="mt-2 text-[var(--muted)]">Welcome back. Pick up where you left off.</p>
        <ul className="mt-8 divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)]">
          {modules.map(({ href, label, desc, icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="group flex items-center gap-4 px-4 py-5 transition-colors hover:bg-[var(--card-raised)] focus-visible:outline-offset-[-2px] sm:px-6"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                  <NavIcon name={icon} className="size-[1.35rem]" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold transition-colors group-hover:text-[var(--accent)]">{label}</h2>
                  <p className="mt-0.5 text-sm text-[var(--muted)]">{desc}</p>
                </div>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-5 shrink-0 text-[var(--muted)] transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                >
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </AuthGuard>
  );
}
