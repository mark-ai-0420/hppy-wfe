import { NextRequest, NextResponse } from "next/server";
import { updateServerItem, deleteServerItem, sanitizeCode } from "@/lib/server-storage";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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

    // Allowlist and validate editable fields
    const safeUpdates: Record<string, unknown> = {};

    if (typeof body.title === "string" && body.title.trim()) {
      safeUpdates.title = body.title.trim();
    }
    if (typeof body.brandVendor === "string") {
      safeUpdates.brandVendor = body.brandVendor.trim();
    }
    if (typeof body.url === "string") {
      safeUpdates.url = body.url.trim();
    }
    if (typeof body.currentPrice === "number" && Number.isFinite(body.currentPrice) && body.currentPrice >= 0 && body.currentPrice < 1e12) {
      safeUpdates.currentPrice = body.currentPrice;
    }
    if (typeof body.originalPrice === "number" && Number.isFinite(body.originalPrice) && body.originalPrice >= 0 && body.originalPrice < 1e12) {
      safeUpdates.originalPrice = body.originalPrice;
    }
    if (typeof body.currency === "string") {
      safeUpdates.currency = body.currency;
    }
    if (typeof body.imageUrl === "string") {
      safeUpdates.imageUrl = body.imageUrl;
    }
    if (typeof body.isStarred === "boolean") {
      safeUpdates.isStarred = body.isStarred;
    }
    if (typeof body.isSecret === "boolean") {
      safeUpdates.isSecret = body.isSecret;
    }
    if (["idea", "planned", "purchased", "delivered"].includes(body.status)) {
      safeUpdates.status = body.status;
    }
    if (["must_have", "dream_item", "nice_to_have"].includes(body.priority)) {
      safeUpdates.priority = body.priority;
    }
    if (["shoes", "bags", "makeup", "jewelry", "clothing", "fragrance", "other"].includes(body.productType)) {
      safeUpdates.productType = body.productType;
    }
    if (Object.prototype.hasOwnProperty.call(body, "variantNotes") && (typeof body.variantNotes === "string" || body.variantNotes === null)) {
      safeUpdates.variantNotes = body.variantNotes ?? undefined;
    }
    if (Object.prototype.hasOwnProperty.call(body, "targetPrice") && ((typeof body.targetPrice === "number" && Number.isFinite(body.targetPrice) && body.targetPrice >= 0 && body.targetPrice < 1e12) || body.targetPrice === null)) {
      safeUpdates.targetPrice = body.targetPrice ?? undefined;
    }
    if (typeof body.occasion === "string") {
      safeUpdates.occasion = body.occasion;
    }

    const updated = await updateServerItem(id, safeUpdates, codeParam);
    if (!updated) {
      return NextResponse.json(
        { error: "Item not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(updated);
  } catch (error: unknown) {
    if (error instanceof Error && error.message.startsWith("Invalid couple code")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("PATCH /api/items/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update item." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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
    const success = await deleteServerItem(id, codeParam);

    if (!success) {
      return NextResponse.json(
        { error: "Item not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, deletedId: id });
  } catch (error: unknown) {
    if (error instanceof Error && error.message.startsWith("Invalid couple code")) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("DELETE /api/items/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete item." },
      { status: 500 }
    );
  }
}
