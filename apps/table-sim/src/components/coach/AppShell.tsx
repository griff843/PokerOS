"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import styles from "./coach.module.css";

const PLACES = [
  { href: "/app/today", label: "Today" },
  { href: "/app/mistakes", label: "Mistakes" },
  { href: "/app/ratings", label: "Ratings" },
  { href: "/app/hands", label: "My hands" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <>
      <nav className={styles.nav} aria-label="Main">
        {PLACES.map((place) => (
          <Link key={place.href} href={place.href} aria-current={pathname.startsWith(place.href) ? "page" : undefined}>
            {place.label}
          </Link>
        ))}
      </nav>
      {children}
    </>
  );
}
