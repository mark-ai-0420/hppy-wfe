import { NextRequest, NextResponse } from "next/server";
import { readServerItems, createServerItem, sanitizeCode } from "@/lib/server-storage";

export async function GET(req: NextRequest) {
  try {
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
    const role = roleParam === "wife" ? "wife" : "husband";
    const items = await readServerItems(role, codeParam);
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
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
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

    const validProductTypes = ["shoes", "bags", "makeup", "jewelry", "clothing", "fragrance", "other"];
    const validStatuses = ["idea", "planned", "purchased", "delivered"];
    const validPriorities = ["must_have", "dream_item", "nice_to_have"];

    const productType = validProductTypes.includes(body.productType)
      ? body.productType
      : "other";

    const status = validStatuses.includes(body.status)
      ? body.status
      : "idea";

    const priority = validPriorities.includes(body.priority)
      ? body.priority
      : "must_have";

    const rawUrl = typeof body.url === "string" ? body.url.trim() : "#";
    const brandVendor = typeof body.brandVendor === "string" && body.brandVendor.trim() ? body.brandVendor.trim() : "Store";
    const currency = typeof body.currency === "string" && body.currency.trim() ? body.currency.trim() : "$";
    const imageUrl = typeof body.imageUrl === "string" && body.imageUrl.trim()
      ? body.imageUrl.trim()
      : "https://images.unsplash.com/photo-1549465220-1a8b9238cd48?q=80&w=800&auto=format&fit=crop";

    const currentPrice = typeof body.currentPrice === "number" && Number.isFinite(body.currentPrice) && body.currentPrice < 1e12
      ? Math.max(0, body.currentPrice)
      : 0;
    const originalPrice = typeof body.originalPrice === "number" && Number.isFinite(body.originalPrice) && body.originalPrice < 1e12
      ? Math.max(0, body.originalPrice)
      : currentPrice;

    const variantNotes = typeof body.variantNotes === "string" && body.variantNotes.trim() ? body.variantNotes.trim() : undefined;
    const targetPrice = typeof body.targetPrice === "number" && Number.isFinite(body.targetPrice) && body.targetPrice < 1e12
      ? Math.max(0, body.targetPrice)
      : undefined;
    const occasion = typeof body.occasion === "string" && body.occasion.trim() ? body.occasion.trim() : "Birthday";
    const additionalImages = Array.isArray(body.additionalImages)
      ? body.additionalImages.filter((img: unknown): img is string => typeof img === "string")
      : [];

    const created = await createServerItem(
      {
        url: rawUrl,
        title: body.title.trim(),
        brandVendor,
        currentPrice,
        originalPrice,
        currency,
        imageUrl,
        additionalImages,
        status,
        priority,
        productType,
        isStarred: Boolean(body.isStarred),
        isSecret: Boolean(body.isSecret),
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
    console.error("POST /api/items error:", error);
    return NextResponse.json(
      { error: "Failed to create wishlist item." },
      { status: 500 }
    );
  }
}
