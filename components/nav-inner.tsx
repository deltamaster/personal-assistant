"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIcon, type NavIconName } from "@/components/nav-icons";
import { useClientSession } from "@/components/session-provider";
import { withTrailingSlash } from "@/lib/trailing-slash";

const links: { href: string; label: string; icon: NavIconName }[] = [
  { href: "/", label: "Dashboard", icon: "home" },
  { href: "/movies/", label: "Movies", icon: "movies" },
  { href: "/portfolio/", label: "Portfolio", icon: "portfolio" },
  { href: "/travel/", label: "Travel", icon: "travel" },
  { href: "/songs/", label: "Songs", icon: "songs" },
  { href: "/insights/", label: "Insights", icon: "insights" },
];

export function NavInner() {
  const pathname = usePathname();
  const normalizedPath = withTrailingSlash(pathname ?? "/");
  const { session } = useClientSession();

  if (!pathname || pathname.startsWith("/auth")) return null;

  return (
    <header className="z-40 border-b border-[var(--border)] bg-[var(--background)] md:sticky md:top-0">
      <div className="mx-auto flex min-w-0 max-w-6xl items-center justify-between gap-3 px-4 py-2 md:px-6">
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-[var(--border)] bg-[var(--card)] pb-[env(safe-area-inset-bottom)] md:static md:flex md:min-w-0 md:gap-1 md:border-0 md:bg-transparent md:pb-0"
        >
          {links.map(({ href, label, icon }) => {
            const active =
              normalizedPath === href ||
              (href !== "/" && normalizedPath.startsWith(href));
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-offset-[-2px] md:min-h-10 md:flex-row md:gap-2 md:rounded-lg md:px-3 md:text-sm ${
                  active
                    ? "text-[var(--accent)] before:absolute before:inset-x-4 before:top-0 before:h-0.5 before:bg-[var(--accent)] md:bg-[var(--accent-soft)] md:before:hidden"
                    : "text-[var(--muted)] hover:text-[var(--foreground)] md:hover:bg-[var(--card-raised)]"
                }`}
              >
                <NavIcon name={icon} className="size-5 shrink-0 md:size-[1.1rem]" />
                <span className="max-w-full truncate">{label}</span>
              </Link>
            );
          })}
        </nav>
        <Link href="/" className="py-2 text-sm font-semibold md:hidden">
          Personal Dashboard
        </Link>
        {session?.user && (
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-[var(--muted)] lg:inline">{session.user.name}</span>
            <a
              href="/api/auth/signout/"
              className="inline-flex min-h-10 items-center rounded-lg border border-[var(--border)] px-3 text-[var(--muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--foreground)]"
            >
              Sign out
            </a>
          </div>
        )}
      </div>
    </header>
  );
}
