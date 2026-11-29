import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Constant-time comparison of the bearer token against CRON_SECRET (L-2). */
function isAuthorized(provided: string | null, secret: string | undefined): boolean {
  if (!provided || !secret) return false;
  const providedBytes = Buffer.from(provided, "utf8");
  const secretBytes = Buffer.from(secret, "utf8");
  if (providedBytes.length !== secretBytes.length) return false;
  return timingSafeEqual(providedBytes, secretBytes);
}

/** Purge rooms that expired more than an hour ago (SPEC §11.13 / §5.6.9). */
export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const provided = authHeader?.replace(/^Bearer\s+/i, "") ?? null;

  if (!isAuthorized(provided, env.CRON_SECRET)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("purge_expired_rooms");
    if (error) throw error;
    return NextResponse.json(
      { ok: true, purged: typeof data === "number" ? data : 0 },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[cron] purge failed:", err);
    return NextResponse.json(
      { ok: false, error: "Purge failed" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}