import { NextRequest, NextResponse } from "next/server";
import { extractProductMetadata } from "@/lib/extractor";
import { sanitizeCode, readServerItems } from "@/lib/server-storage";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "A valid JSON object payload is required." },
        { status: 400 }
      );
    }

    const { url, previousPrice, currency } = body;

    if (!url || typeof url !== "string" || !url.trim().startsWith("http")) {
      return NextResponse.json(
        { error: "A valid HTTP(S) URL is required to check price." },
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
      const codeParam = req.nextUrl.searchParams.get("code") || body.code;

      if (codeParam && typeof codeParam === "string") {
        try {
          const sanitized = sanitizeCode(codeParam);
          // Verify that the requested URL actually exists in this couple's wishlist storage
          const items = await readServerItems("husband", sanitized);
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
