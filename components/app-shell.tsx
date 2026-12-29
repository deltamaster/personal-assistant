"use client";

import { usePathname } from "next/navigation";
import { NavInner } from "@/components/nav-inner";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hasNav = Boolean(pathname) && !pathname?.startsWith("/auth");

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <NavInner />
      <main
        id="main-content"
        tabIndex={-1}
        className={`mx-auto w-full min-w-0 max-w-6xl px-4 pt-6 outline-none md:px-6 md:py-10 ${
          hasNav ? "pb-24" : "pb-8"
        }`}
      >
        {children}
      </main>
    </>
  );
}
