import { NextRequest, NextResponse } from "next/server";
import { extractProductMetadata } from "@/lib/extractor";
import { sanitizeCode, readServerItems, authenticateHusbandPin } from "@/lib/server-storage";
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
    const rate = await checkRateLimit(`cron:price:${ip}`, 30, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many price check requests. Please wait a moment." },
        { status: 429, headers: { "Retry-After": String(rate.resetSeconds) } }
      );
    }

    const raw = await req.text();
    if (raw.length > 8192) {
      return NextResponse.json(
        { error: "Payload too large. Maximum size is 8KB." },
        { status: 413 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw);
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return NextResponse.json(
          { error: "A valid JSON object payload is required." },
          { status: 400 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: "A valid JSON object payload is required." },
        { status: 400 }
      );
    }

    const { url, previousPrice, currency } = body;

    if (!url || typeof url !== "string" || !url.trim().startsWith("http") || url.length > 2048) {
      return NextResponse.json(
        { error: "A valid HTTP(S) URL (max 2048 characters) is required to check price." },
        { status: 400 }
      );
    }

    const trimmedUrl = url.trim();

    // Validate authorization if CRON_SECRET is configured
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret) {
      const authHeader = req.headers.get("authorization");
      const isBearerValid = authHeader === `Bearer ${cronSecret}`;

      let isCoupleItemAuthorized = false;
      const codeParam = req.nextUrl.searchParams.get("code") || (typeof body.code === "string" ? body.code : null);

      if (codeParam && typeof codeParam === "string") {
        try {
          const sanitized = sanitizeCode(codeParam);
          const pinHeader = req.headers.get("x-husband-pin");
          let isHusbandAuth = false;

          if (pinHeader) {
            const auth = await authenticateHusbandPin(sanitized, ip, pinHeader);
            if (auth.locked) {
              return NextResponse.json(
                { error: "Too many incorrect PIN attempts. Locked out for security." },
                { status: 429, headers: { "Retry-After": String(auth.retryAfterSeconds) } }
              );
            }
            isHusbandAuth = auth.authorized;
          }

          // Items visible based on auth level
          const items = await readServerItems(isHusbandAuth ? "husband" : "wife", sanitized, isHusbandAuth);
          isCoupleItemAuthorized = items.some((i) => i.url === trimmedUrl);
        } catch {
          isCoupleItemAuthorized = false;
        }
      }

      if (!isBearerValid && !isCoupleItemAuthorized) {
        return NextResponse.json(
          { error: "Unauthorized. Valid authorization token or couple item ownership required." },
          { status: 401 }
        );
      }
    }

    const latest = await extractProductMetadata(trimmedUrl);

    let priceDropped = false;
    let percentOff = 0;

    const previousCurrency =
      typeof currency === "string" && currency.trim() ? currency.trim().toUpperCase() : null;
    const latestCurrency = latest.currency ? latest.currency.trim().toUpperCase() : null;
    const currenciesMatch = !previousCurrency || previousCurrency === latestCurrency;

    if (
      latest.price !== null &&
      typeof previousPrice === "number" &&
      Number.isFinite(previousPrice) &&
      previousPrice > 0 &&
      currenciesMatch &&
      latest.price < previousPrice
    ) {
      priceDropped = true;
      percentOff = Math.round(((previousPrice - latest.price) / previousPrice) * 100);
    }

    return NextResponse.json({
      success: true,
      currentPrice: latest.price,
      currency: latest.currency,
      priceDropped,
      percentOff,
      checkedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Price check error:", error);
    return NextResponse.json(
      { error: "Failed to re-check price." },
      { status: 500 }
    );
  }
}
