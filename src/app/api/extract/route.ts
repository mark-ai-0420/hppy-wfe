import { NextRequest, NextResponse } from "next/server";
import { extractProductMetadata } from "@/lib/extractor";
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
    const rate = await checkRateLimit(`extract:${ip}`, 20, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many extraction requests. Please wait a moment." },
        { status: 429, headers: { "Retry-After": String(rate.resetSeconds) } }
      );
    }

    const rawText = await req.text();
    if (rawText.length > 8192) {
      return NextResponse.json(
        { error: "Payload too large." },
        { status: 413 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request payload." },
        { status: 400 }
      );
    }

    const { url } = body;

    if (!url || typeof url !== "string" || !url.trim()) {
      return NextResponse.json(
        { error: "A valid product URL is required." },
        { status: 400 }
      );
    }

    const trimmedUrl = url.trim();
    if (trimmedUrl.length > 2048 || (!trimmedUrl.startsWith("http://") && !trimmedUrl.startsWith("https://"))) {
      return NextResponse.json(
        { error: "Please enter a valid HTTP or HTTPS product link." },
        { status: 400 }
      );
    }

    const data = await extractProductMetadata(trimmedUrl);
    return NextResponse.json(data);
  } catch (error) {
    console.error("API extract error:", error);
    return NextResponse.json(
      { error: "Failed to extract product details from this link." },
      { status: 500 }
    );
  }
}
