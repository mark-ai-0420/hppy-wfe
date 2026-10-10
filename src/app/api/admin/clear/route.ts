import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { clearAllServerItems } from "@/lib/server-storage";
import { checkRateLimit } from "@/lib/rate-limiter";

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "anonymous"
  );
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = await checkRateLimit(`admin:clear:${ip}`, 5, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many clear requests. Please wait." },
        { status: 429, headers: { "Retry-After": String(rate.resetSeconds) } }
      );
    }

    const authHeader = req.headers.get("authorization");
    const adminKeyHeader = req.headers.get("x-admin-key");
    const token =
      adminKeyHeader || (authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null);

    const adminKey = process.env.ADMIN_SECRET_KEY;

    if (!adminKey || adminKey === "[SENSITIVE]") {
      return NextResponse.json(
        { error: "Server admin secret key is not configured." },
        { status: 403 }
      );
    }

    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const a = Buffer.from(token);
    const b = Buffer.from(adminKey);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const result = await clearAllServerItems();
    return NextResponse.json(result);
  } catch (error) {
    console.error("Failed to clear database:", error);
    return NextResponse.json({ error: "Failed to clear database" }, { status: 500 });
  }
}
