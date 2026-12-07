import { cookies } from "next/headers";
import { z } from "zod";
import { DEMO_COOKIE, signDemoSession } from "@/lib/auth/demo-session";
import { supabaseConfigured } from "@/lib/env";

const bodySchema = z.object({ kind: z.enum(["researcher", "admin"]) });

export async function POST(request: Request) {
  if (supabaseConfigured()) {
    return Response.json(
      { error: "Supabase auth is configured. Demo sessions are disabled so they are not mixed with real accounts." },
      { status: 409 },
    );
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Choose a demo session." }, { status: 400 });
  const token = signDemoSession(parsed.data.kind);
  const jar = await cookies();
  jar.set(DEMO_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return Response.json({ ok: true, mode: "demo" });
}
