import { NextRequest, NextResponse } from "next/server";
import {
  readServerItems,
  createServerItem,
  sanitizeCode,
  authenticateHusbandPin,
} from "@/lib/server-storage";
import { checkRateLimit } from "@/lib/rate-limiter";
import { ItemStatus, PriorityLevel, ProductType } from "@/types/wishlist";

function sanitizeItemUrl(raw?: unknown): string {
  if (typeof raw !== "string" || !raw.trim()) return "#";
  const trimmed = raw.trim();
  if (trimmed === "#") return "#";
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.slice(0, 2048);
  }
  return "#";
}

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "anonymous"
  );
}

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = await checkRateLimit(`items:get:${ip}`, 120, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a moment." },
        { status: 429, headers: { "Retry-After": String(rate.resetSeconds) } }
      );
    }

    const roleParam = req.nextUrl.searchParams.get("role");
    const codeParam = req.nextUrl.searchParams.get("code");
    if (!codeParam || !codeParam.trim()) {
      return NextResponse.json({ error: "Couple code is required." }, { status: 400 });
    }
    try {
      sanitizeCode(codeParam);
    } catch (err: unknown) {
      if (err instanceof Error) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
    }

    const husbandPinHeader = req.headers.get("x-husband-pin");
    let isHusbandAuth = false;

    if (roleParam === "husband") {
      const auth = await authenticateHusbandPin(codeParam, ip, husbandPinHeader);
      if (auth.locked) {
        return NextResponse.json(
          { error: "Too many incorrect PIN attempts. Locked out for security." },
          { status: 429, headers: { "Retry-After": String(auth.retryAfterSeconds) } }
        );
      }
      if (!auth.authorized) {
        return NextResponse.json(
          { error: "Husband HQ Passcode required to view husband tracker." },
          { status: 401 }
        );
      }
      isHusbandAuth = true;
    }

    const role = roleParam === "husband" && isHusbandAuth ? "husband" : "wife";
    const items = await readServerItems(role, codeParam, isHusbandAuth);
    return NextResponse.json(items);
  } catch (error: unknown) {
    if (error instanceof Error && error.message.startsWith("Invalid couple code")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("GET /api/items error:", error);
    return NextResponse.json(
      { error: "Failed to fetch wishlist items." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = await checkRateLimit(`items:post:${ip}`, 45, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many item creation requests. Please wait a moment." },
        { status: 429, headers: { "Retry-After": String(rate.resetSeconds) } }
      );
    }

    const codeParam = req.nextUrl.searchParams.get("code");
    if (!codeParam || !codeParam.trim()) {
      return NextResponse.json({ error: "Couple code is required." }, { status: 400 });
    }
    try {
      sanitizeCode(codeParam);
    } catch (err: unknown) {
      if (err instanceof Error) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
    }

    const rawText = await req.text();
    if (rawText.length > 65536) {
      return NextResponse.json(
        { error: "Payload too large. Maximum payload size is 64KB." },
        { status: 413 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(rawText);
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return NextResponse.json(
          { error: "Invalid JSON request payload." },
          { status: 400 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request payload." },
        { status: 400 }
      );
    }

    if (typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json(
        { error: "A valid string product title is required." },
        { status: 400 }
      );
    }

    // Protect secret surprise items and sensitive statuses with husband PIN
    const isSecret = body.isSecret === true;
    const isSensitive =
      isSecret ||
      body.status === "purchased" ||
      body.status === "delivered";

    if (isSensitive) {
      const husbandPinHeader = req.headers.get("x-husband-pin");
      const auth = await authenticateHusbandPin(codeParam, ip, husbandPinHeader);
      if (auth.locked) {
        return NextResponse.json(
          { error: "Too many incorrect PIN attempts. Locked out for security." },
          { status: 429, headers: { "Retry-After": String(auth.retryAfterSeconds) } }
        );
      }
      if (!auth.authorized) {
        return NextResponse.json(
          { error: "Husband HQ Passcode required to create secret or purchased items." },
          { status: 401 }
        );
      }
    }

    const validProductTypes = ["shoes", "bags", "makeup", "jewelry", "clothing", "fragrance", "other"];
    const validStatuses = ["idea", "planned", "purchased", "delivered"];
    const validPriorities = ["must_have", "dream_item", "nice_to_have"];

    const productType: ProductType =
      typeof body.productType === "string" && validProductTypes.includes(body.productType)
        ? (body.productType as ProductType)
        : "other";

    const status: ItemStatus =
      typeof body.status === "string" && validStatuses.includes(body.status)
        ? (body.status as ItemStatus)
        : "idea";

    const priority: PriorityLevel =
      typeof body.priority === "string" && validPriorities.includes(body.priority)
        ? (body.priority as PriorityLevel)
        : "must_have";

    const rawUrl = sanitizeItemUrl(body.url);
    const brandVendor = typeof body.brandVendor === "string" && body.brandVendor.trim()
      ? body.brandVendor.trim().slice(0, 100)
      : "Store";
    const currency = typeof body.currency === "string" && body.currency.trim()
      ? body.currency.trim().slice(0, 10)
      : "$";
    const imageUrl = sanitizeItemUrl(body.imageUrl);
    const finalImageUrl = imageUrl !== "#"
      ? imageUrl
      : "https://images.unsplash.com/photo-1549465220-1a8b9238cd48?q=80&w=800&auto=format&fit=crop";

    const currentPrice = typeof body.currentPrice === "number" && Number.isFinite(body.currentPrice)
      ? Math.min(100_000_000, Math.max(0, body.currentPrice))
      : 0;
    const originalPrice = typeof body.originalPrice === "number" && Number.isFinite(body.originalPrice)
      ? Math.min(100_000_000, Math.max(0, body.originalPrice))
      : currentPrice;

    const variantNotes = typeof body.variantNotes === "string" && body.variantNotes.trim()
      ? body.variantNotes.trim().slice(0, 1000)
      : undefined;
    const targetPrice = typeof body.targetPrice === "number" && Number.isFinite(body.targetPrice)
      ? Math.min(100_000_000, Math.max(0, body.targetPrice))
      : undefined;
    const occasion = typeof body.occasion === "string" && body.occasion.trim()
      ? body.occasion.trim().slice(0, 100)
      : "Birthday";

    const additionalImages = Array.isArray(body.additionalImages)
      ? body.additionalImages
          .slice(0, 10)
          .map(sanitizeItemUrl)
          .filter((img) => img !== "#")
      : [];

    const created = await createServerItem(
      {
        url: rawUrl,
        title: body.title.trim().slice(0, 300),
        brandVendor,
        currentPrice,
        originalPrice,
        currency,
        imageUrl: finalImageUrl,
        additionalImages,
        status,
        priority,
        productType,
        isStarred: body.isStarred === true,
        isSecret,
        variantNotes,
        targetPrice,
        occasion,
      },
      codeParam
    );

    return NextResponse.json(created, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof Error && error.message.startsWith("Invalid couple code")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof Error && error.message.includes("capacity limit")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("POST /api/items error:", error);
    return NextResponse.json(
      { error: "Failed to create wishlist item." },
      { status: 500 }
    );
  }
}
