import { z } from "zod";
import { billingStatus, createCheckout } from "@/billing/stripe";
import { getSession } from "@/lib/auth/session";

const bodySchema = z.object({ tier: z.enum(["starter", "pro", "business"]) });

export async function POST(request: Request) {
  const status = billingStatus();
  if (!status.active) return Response.json({ error: status.reason }, { status: 409 });
  const session = await getSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Unknown tier." }, { status: 400 });
  const origin = new URL(request.url).origin;
  const result = await createCheckout({
    tier: parsed.data.tier,
    userId: session.userId,
    email: session.email,
    origin,
  });
  if ("error" in result) return Response.json({ error: result.error }, { status: 409 });
  return Response.json(result);
}
