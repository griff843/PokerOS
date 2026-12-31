"use client";

import { AppShell } from "@/components/coach/AppShell";
import { SessionProvider } from "@/lib/session-context";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AppShell>{children}</AppShell>
    </SessionProvider>
  );
}
