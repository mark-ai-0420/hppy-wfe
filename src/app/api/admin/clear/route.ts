import { NextRequest, NextResponse } from "next/server";
import { clearAllServerItems } from "@/lib/server-storage";

export async function POST(req: NextRequest) {
  try {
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

    if (!token || token !== adminKey) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const result = await clearAllServerItems();
    return NextResponse.json(result);
  } catch (error) {
    console.error("Failed to clear database:", error);
    return NextResponse.json({ error: "Failed to clear database" }, { status: 500 });
  }
}
