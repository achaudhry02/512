import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6 py-16">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-accent">SourceScout AI</p>
      <h1 className="text-5xl font-semibold tracking-tight">Find wholesale products without inventing the numbers.</h1>
      <p className="text-lg text-muted">
        Research Amazon FBA opportunities, compare suppliers, and score profit with unknown data left unknown.
        The demo catalog is synthetic and labeled. SourceScout never places purchase orders.
      </p>
      <div className="flex gap-3">
        <Link href="/login" className="rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground">
          Open the demo
        </Link>
        <Link href="/login" className="rounded-full border border-line px-5 py-3 text-sm">
          Sign in
        </Link>
      </div>
    </main>
  );
}
