"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Priorities", match: (p: string) => p === "/" },
  { href: "/schedule/", label: "Study plan", match: (p: string) => p.startsWith("/schedule") },
];

export function AppHeader({ showTabs = true }: { showTabs?: boolean }) {
  const pathname = usePathname() ?? "/";
  return (
    <header className="mb-4">
      <div className="flex items-center justify-between">
        <Link href="/" className="text-xl font-bold tracking-tight">
          Finals<span className="text-accent">Plan</span>
        </Link>
        <Link href="/settings/" className="text-sm text-muted hover:text-ink">
          GPA scale
        </Link>
      </div>
      {showTabs && (
        <nav className="mt-3 inline-flex rounded-full border border-line bg-surface-2 p-0.5 text-sm" aria-label="Sections">
          {TABS.map((t) => {
            const active = t.match(pathname);
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-full px-4 py-1.5 font-medium ${active ? "bg-surface text-ink shadow-sm" : "text-muted"}`}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
