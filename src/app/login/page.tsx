"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function enter(kind: "researcher" | "admin") {
    setError(null);
    const response = await fetch("/api/auth/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind }),
    });
    const json = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(json.error ?? "Demo sign-in failed.");
      return;
    }
    router.push("/dashboard");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6">
      <Card>
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">Demo session</p>
        <h1 className="mt-2 text-3xl font-semibold">SourceScout AI</h1>
        <p className="mt-2 text-sm text-muted">
          These sessions are local and labeled DEMO. They are disabled when Supabase credentials are configured.
          No marketplace data is loaded.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button data-testid="demo-login" onClick={() => void enter("researcher")}>
            Continue as demo researcher
          </Button>
          <Button variant="ghost" data-testid="demo-admin" onClick={() => void enter("admin")}>
            Continue as demo admin
          </Button>
        </div>
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      </Card>
    </main>
  );
}
