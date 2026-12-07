import { billingStatus } from "@/billing/stripe";
import { getStore } from "@/data/memory";
import { PLANS } from "@/domain/entitlements";
import { getSession } from "@/lib/auth/session";
import { sessionPayload } from "@/server/research";

export async function GET() {
  const session = await getSession();
  if (!session) return Response.json({ session: null, billing: billingStatus(), plans: PLANS });
  const user = getStore().ensureUser({
    userId: session.userId,
    email: session.email,
    displayName: session.displayName,
    role: session.role,
  });
  return Response.json({ session: sessionPayload(user, session.mode), billing: billingStatus(), plans: PLANS });
}
