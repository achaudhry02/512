import { createHmac, timingSafeEqual } from "node:crypto";

export const DEMO_COOKIE = "ss_demo";

export interface DemoClaims {
  sub: string;
  email: string;
  name: string;
  role: "user" | "admin";
  exp: number;
  mode: "demo";
}

const DEMO_USERS = {
  researcher: {
    sub: "demo-researcher",
    email: "researcher@sourcescout.demo",
    name: "Demo Researcher",
    role: "user" as const,
  },
  admin: {
    sub: "demo-admin",
    email: "admin@sourcescout.demo",
    name: "Demo Admin",
    role: "admin" as const,
  },
};

export function demoSecret(): string {
  return process.env.DEMO_SESSION_SECRET || "sourcescout-local-demo-only";
}

export function signDemoSession(kind: "researcher" | "admin"): string {
  const person = DEMO_USERS[kind];
  const claims: DemoClaims = {
    ...person,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
    mode: "demo",
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const sig = createHmac("sha256", demoSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function readDemoSession(token: string | undefined): DemoClaims | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", demoSecret()).update(payload).digest("base64url");
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as DemoClaims;
    if (claims.mode !== "demo" || claims.exp < Math.floor(Date.now() / 1000)) return null;
    if (claims.role !== "user" && claims.role !== "admin") return null;
    return claims;
  } catch {
    return null;
  }
}
