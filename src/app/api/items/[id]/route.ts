import { NextRequest, NextResponse } from "next/server";
import {
  updateServerItem,
  deleteServerItem,
  readServerItems,
  sanitizeCode,
  authenticateHusbandPin,
} from "@/lib/server-storage";
import { checkRateLimit } from "@/lib/rate-limiter";
import { ItemStatus, PriorityLevel, ProductType, WishlistItem } from "@/types/wishlist";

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

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ip = getClientIp(req);
    const rate = await checkRateLimit(`items:patch:${ip}`, 60, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many update requests. Please wait a moment." },
        { status: 429, headers: { "Retry-After": String(rate.resetSeconds) } }
      );
    }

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

    // Check existing item to prevent secret leak or unauthorized status tampering
    const allItems = await readServerItems("husband", codeParam, true);
    const existing = allItems.find((i) => i.id === id);
    if (!existing) {
      return NextResponse.json({ error: "Item not found." }, { status: 404 });
    }

    const husbandPinHeader = req.headers.get("x-husband-pin");
    let isHusbandAuth = false;

    // Strict validation of status, priority, and productType enum values
    const validStatuses: ItemStatus[] = ["idea", "planned", "purchased", "delivered"];
    if (body.status !== undefined) {
      if (typeof body.status !== "string" || !validStatuses.includes(body.status as ItemStatus)) {
        return NextResponse.json({ error: "Invalid status value." }, { status: 400 });
      }
    }

    const validPriorities: PriorityLevel[] = ["must_have", "dream_item", "nice_to_have"];
    if (body.priority !== undefined) {
      if (typeof body.priority !== "string" || !validPriorities.includes(body.priority as PriorityLevel)) {
        return NextResponse.json({ error: "Invalid priority value." }, { status: 400 });
      }
    }

    const validProductTypes: ProductType[] = ["shoes", "bags", "makeup", "jewelry", "clothing", "fragrance", "other"];
    if (body.productType !== undefined) {
      if (typeof body.productType !== "string" || !validProductTypes.includes(body.productType as ProductType)) {
        return NextResponse.json({ error: "Invalid productType value." }, { status: 400 });
      }
    }

    // Identify if the item is sensitive or if the request attempts to modify sensitive state
    const isExistingSensitive =
      existing.isSecret ||
      existing.status === "purchased" ||
      existing.status === "delivered";

    const isModifyingSensitiveState =
      body.isSecret !== undefined ||
      body.status === "purchased" ||
      body.status === "delivered" ||
      (isExistingSensitive && body.status !== undefined);

    if (isExistingSensitive || isModifyingSensitiveState) {
      const auth = await authenticateHusbandPin(codeParam, ip, husbandPinHeader);
      if (auth.locked) {
        return NextResponse.json(
          { error: "Too many incorrect PIN attempts. Locked out for security." },
          { status: 429, headers: { "Retry-After": String(auth.retryAfterSeconds) } }
        );
      }
      if (!auth.authorized) {
        return NextResponse.json(
          { error: "Husband HQ Passcode required to modify this item." },
          { status: 401 }
        );
      }
      isHusbandAuth = true;
    } else if (husbandPinHeader) {
      const auth = await authenticateHusbandPin(codeParam, ip, husbandPinHeader);
      isHusbandAuth = auth.authorized;
    }

    // Allowlist and validate editable fields
    const safeUpdates: Partial<WishlistItem> = {};

    if (typeof body.title === "string" && body.title.trim()) {
      safeUpdates.title = body.title.trim().slice(0, 300);
    }
    if (typeof body.brandVendor === "string") {
      safeUpdates.brandVendor = body.brandVendor.trim().slice(0, 100);
    }
    if (typeof body.url === "string") {
      safeUpdates.url = sanitizeItemUrl(body.url);
    }
    if (typeof body.currentPrice === "number" && Number.isFinite(body.currentPrice) && body.currentPrice >= 0) {
      safeUpdates.currentPrice = Math.min(100_000_000, body.currentPrice);
    }
    if (typeof body.originalPrice === "number" && Number.isFinite(body.originalPrice) && body.originalPrice >= 0) {
      safeUpdates.originalPrice = Math.min(100_000_000, body.originalPrice);
    }
    if (typeof body.currency === "string") {
      safeUpdates.currency = body.currency.trim().slice(0, 10);
    }
    if (typeof body.imageUrl === "string") {
      const sanitizedImg = sanitizeItemUrl(body.imageUrl);
      if (sanitizedImg !== "#") safeUpdates.imageUrl = sanitizedImg;
    }
    if (typeof body.isStarred === "boolean") {
      safeUpdates.isStarred = body.isStarred;
    }
    if (typeof body.isSecret === "boolean" && isHusbandAuth) {
      safeUpdates.isSecret = body.isSecret;
    }
    if (typeof body.status === "string" && validStatuses.includes(body.status as ItemStatus)) {
      safeUpdates.status = body.status as ItemStatus;
    }
    if (typeof body.priority === "string" && validPriorities.includes(body.priority as PriorityLevel)) {
      safeUpdates.priority = body.priority as PriorityLevel;
    }
    if (typeof body.productType === "string" && validProductTypes.includes(body.productType as ProductType)) {
      safeUpdates.productType = body.productType as ProductType;
    }
    if (Object.prototype.hasOwnProperty.call(body, "variantNotes") && (typeof body.variantNotes === "string" || body.variantNotes === null)) {
      safeUpdates.variantNotes = typeof body.variantNotes === "string" ? body.variantNotes.trim().slice(0, 1000) : undefined;
    }
    if (Object.prototype.hasOwnProperty.call(body, "targetPrice") && ((typeof body.targetPrice === "number" && Number.isFinite(body.targetPrice) && body.targetPrice >= 0) || body.targetPrice === null)) {
      safeUpdates.targetPrice = typeof body.targetPrice === "number" ? Math.min(100_000_000, body.targetPrice) : undefined;
    }
    if (typeof body.occasion === "string") {
      safeUpdates.occasion = body.occasion.trim().slice(0, 100);
    }

    const updated = await updateServerItem(id, safeUpdates, codeParam, isHusbandAuth);
    if (!updated) {
      return NextResponse.json(
        { error: "Item not found." },
        { status: 404 }
      );
    }

    // If caller is wife (unauthenticated husband PIN) and updated item ended up secret, hide it
    if (!isHusbandAuth && (updated.isSecret || updated.status === "purchased" || updated.status === "delivered")) {
      return NextResponse.json({ success: true, id: updated.id });
    }

    return NextResponse.json(updated);
  } catch (error: unknown) {
    if (error instanceof Error && error.message.includes("Husband HQ Passcode required")) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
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
    const ip = getClientIp(req);
    const rate = await checkRateLimit(`items:delete:${ip}`, 45, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many delete requests. Please wait a moment." },
        { status: 429, headers: { "Retry-After": String(rate.resetSeconds) } }
      );
    }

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

    // Verify whether the item is sensitive (secret, purchased, delivered); if so, require husband PIN
    const allItems = await readServerItems("husband", codeParam, true);
    const existing = allItems.find((i) => i.id === id);
    if (!existing) {
      return NextResponse.json({ error: "Item not found." }, { status: 404 });
    }

    const husbandPinHeader = req.headers.get("x-husband-pin");
    let isHusbandAuth = false;

    const isExistingSensitive =
      existing.isSecret ||
      existing.status === "purchased" ||
      existing.status === "delivered";

    if (isExistingSensitive) {
      const auth = await authenticateHusbandPin(codeParam, ip, husbandPinHeader);
      if (auth.locked) {
        return NextResponse.json(
          { error: "Too many incorrect PIN attempts. Locked out for security." },
          { status: 429, headers: { "Retry-After": String(auth.retryAfterSeconds) } }
        );
      }
      if (!auth.authorized) {
        return NextResponse.json(
          { error: "Husband HQ Passcode required to delete this item." },
          { status: 401 }
        );
      }
      isHusbandAuth = true;
    } else if (husbandPinHeader) {
      const auth = await authenticateHusbandPin(codeParam, ip, husbandPinHeader);
      isHusbandAuth = auth.authorized;
    }

    const success = await deleteServerItem(id, codeParam, isHusbandAuth);

    if (!success) {
      return NextResponse.json(
        { error: "Item not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, deletedId: id });
  } catch (error: unknown) {
    if (error instanceof Error && error.message.includes("Husband HQ Passcode required")) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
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
