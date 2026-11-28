import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Purge rooms that expired more than an hour ago (SPEC §11.13 / §5.6.9). */
export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const provided = authHeader?.replace(/^Bearer\s+/i, "");

  if (!env.CRON_SECRET || !provided || provided !== env.CRON_SECRET) {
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