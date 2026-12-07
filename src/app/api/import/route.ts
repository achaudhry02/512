import { getStore } from "@/data/memory";
import { getSession } from "@/lib/auth/session";
import { MAX_IMPORT_BYTES } from "@/domain/catalog-rows";
import { parseUpload } from "@/server/parse-upload";
import { fetchImportBody } from "@/server/ssrf";
import { createScan, kickScan } from "@/server/research";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const contentType = request.headers.get("content-type") ?? "";
  const store = getStore();
  const user = store.ensureUser({
    userId: session.userId,
    email: session.email,
    displayName: session.displayName,
    role: session.role,
  });
  const ctx = { store, user, allowDemo: session.mode === "demo" };

  if (contentType.includes("application/json")) {
    const body = (await request.json().catch(() => null)) as { url?: string } | null;
    if (!body?.url) return Response.json({ error: "Missing url." }, { status: 400 });
    try {
      const file = await fetchImportBody(body.url);
      const parsed = await parseUpload(file.filename, file.bytes);
      if (parsed.rows.length === 0) return Response.json({ error: "No valid rows.", errors: parsed.errors }, { status: 400 });
      const created = createScan(ctx, parsed.rows);
      if (!created.ok) return Response.json({ error: created.error }, { status: 429 });
      return Response.json({ job: await kickScan(ctx, created.job.id), errors: parsed.errors, synthetic: ctx.allowDemo });
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.message : "Import failed." }, { status: 400 });
    }
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Missing file." }, { status: 400 });
  if (file.size > MAX_IMPORT_BYTES) return Response.json({ error: "File exceeds the 2 MB import limit." }, { status: 400 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const parsed = await parseUpload(file.name, bytes);
  if (parsed.rows.length === 0) return Response.json({ error: "No valid rows.", errors: parsed.errors }, { status: 400 });
  const created = createScan(ctx, parsed.rows);
  if (!created.ok) return Response.json({ error: created.error, errors: parsed.errors }, { status: 429 });
  return Response.json({ job: await kickScan(ctx, created.job.id), errors: parsed.errors, synthetic: ctx.allowDemo });
}
