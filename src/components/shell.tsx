"use client";

import {
  Bell,
  Bookmark,
  Calculator,
  CreditCard,
  LayoutDashboard,
  LineChart,
  Menu,
  Moon,
  PackageSearch,
  Scale,
  ScanSearch,
  Search,
  Settings,
  Shield,
  Sun,
  Building2,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Badge, Button, cn } from "./ui";

const LINKS = [
  ["/dashboard", "Dashboard", LayoutDashboard],
  ["/hunter", "Product Hunter", Search],
  ["/analyzer", "ASIN Analyzer", ScanSearch],
  ["/suppliers", "Supplier Finder", PackageSearch],
  ["/scanner", "Bulk Scanner", Scale],
  ["/compare", "Comparison", Scale],
  ["/profit", "Profit Calculator", Calculator],
  ["/history", "Historical Analytics", LineChart],
  ["/saved", "Saved Opportunities", Bookmark],
  ["/monitoring", "Monitoring", Bell],
  ["/directory", "Supplier Directory", Building2],
  ["/settings", "Settings", Settings],
  ["/billing", "Subscription", CreditCard],
  ["/admin", "Admin", Shield],
] as const;

type SessionResponse = {
  session: null | {
    user: { email: string; displayName: string; role: string; mode: "demo" | "supabase" };
    provider: { label: string; synthetic: boolean; reason: string };
    tier: string;
    billingActive: boolean;
  };
};

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<SessionResponse["session"]>();

  useEffect(() => {
    let cancelled = false;
    fetch("/api/session")
      .then((response) => response.json())
      .then((json: SessionResponse) => {
        if (cancelled) return;
        if (!json.session) {
          router.replace("/login");
          return;
        }
        setSession(json.session);
      })
      .catch(() => router.replace("/login"));
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className={cn("border-line bg-card md:border-r", open ? "block" : "hidden md:block")}>
        <div className="flex items-center justify-between px-5 py-5">
          <Link href="/dashboard" className="text-lg font-semibold tracking-tight">
            SourceScout
          </Link>
          <button className="md:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <nav className="flex flex-col gap-1 px-3 pb-6">
          {LINKS.map(([href, label, Icon]) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className={cn(
                "flex items-center gap-2 rounded-2xl px-3 py-2 text-sm",
                pathname === href ? "bg-primary text-primary-foreground" : "hover:bg-background",
              )}
            >
              <Icon size={16} />
              {label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 md:px-8">
          <button className="md:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={18} />
          </button>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {session?.user.mode === "demo" ? <Badge tone="demo">DEMO DATA</Badge> : <Badge>Live session</Badge>}
            <span className="text-muted">{session?.user.displayName ?? "Loading session"}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" aria-label="Toggle color theme" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
              {resolvedTheme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                router.replace("/login");
              }}
            >
              Sign out
            </Button>
          </div>
        </header>
        <main className="px-4 py-6 md:px-8">{session ? children : <p className="text-muted">Checking session…</p>}</main>
      </div>
    </div>
  );
}
