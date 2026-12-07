import { cookies } from "next/headers";
import { DEMO_COOKIE } from "@/lib/auth/demo-session";

export async function POST() {
  const jar = await cookies();
  jar.delete(DEMO_COOKIE);
  return Response.json({ ok: true });
}
