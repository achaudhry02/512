import { clsx } from "clsx";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export function cn(...values: Array<string | false | null | undefined>) {
  return clsx(values);
}

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  const styles = {
    primary: "bg-primary text-primary-foreground hover:opacity-90",
    ghost: "border border-line bg-card hover:bg-background",
    danger: "bg-danger text-white hover:opacity-90",
  }[variant];
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-medium transition disabled:opacity-50",
        styles,
        className,
      )}
      {...props}
    />
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-3xl border border-line bg-card p-5 shadow-[var(--shadow)]", className)}>{children}</section>;
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "demo" | "ok" | "warn" | "bad" }) {
  const tones = {
    neutral: "bg-background text-foreground",
    demo: "bg-accent text-white",
    ok: "bg-primary text-primary-foreground",
    warn: "bg-[#f3e1c2] text-[#6a4308] dark:bg-[#3d3118] dark:text-[#f0d7a4]",
    bad: "bg-[#f8d9d4] text-danger dark:bg-[#3a2222]",
  }[tone];
  return <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", tones)}>{children}</span>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-muted">{label}</span>
      {children}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "rounded-2xl border border-line bg-background px-3 py-2 text-sm outline-none focus:border-primary",
        props.className,
      )}
    />
  );
}

export function Unknown({ value }: { value: string }) {
  const unknown = value === "Unknown";
  return <span className={unknown ? "text-muted" : undefined}>{value}</span>;
}
