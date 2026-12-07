import { cookies } from "next/headers";
import { getStore } from "@/data/memory";
import type { SessionUser } from "@/domain/types";
import { DEMO_COOKIE, readDemoSession } from "./demo-session";
import { supabaseConfigured } from "@/lib/env";
import { createSupabaseServer } from "@/lib/supabase/server";

export async function getSession(): Promise<SessionUser | null> {
  if (supabaseConfigured()) {
    const supabase = await createSupabaseServer();
    if (!supabase) return null;
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims?.sub) return null;
    const userId = data.claims.sub;
    const email = typeof data.claims.email === "string" ? data.claims.email : "";
    const { data: profile } = await supabase.from("users").select("role, display_name, email").eq("id", userId).maybeSingle();
    const role = profile?.role === "admin" ? "admin" : "user";
    return {
      userId,
      email: profile?.email ?? email,
      displayName: profile?.display_name ?? email,
      role,
      mode: "supabase",
    };
  }
  const jar = await cookies();
  const claims = readDemoSession(jar.get(DEMO_COOKIE)?.value);
  if (!claims) return null;
  getStore().ensureUser({
    userId: claims.sub,
    email: claims.email,
    displayName: claims.name,
    role: claims.role,
  });
  return {
    userId: claims.sub,
    email: claims.email,
    displayName: claims.name,
    role: claims.role,
    mode: "demo",
  };
}
