import { NextRequest, NextResponse } from "next/server";
import {
  hasHusbandPin,
  setHusbandPin,
  setHusbandPinIfAbsent,
  authenticateHusbandPin,
  sanitizeCode,
} from "@/lib/server-storage";
import { checkRateLimit } from "@/lib/rate-limiter";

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
    const rate = await checkRateLimit(`pin:get:${ip}`, 60, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a moment." },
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

    const exists = await hasHusbandPin(codeParam);
    return NextResponse.json({ hasPin: exists });
  } catch (err: unknown) {
    console.error("GET /api/pin error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = await checkRateLimit(`pin:post:${ip}`, 20, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many PIN attempts. Please wait a moment before trying again." },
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

    const raw = await req.text();
    if (raw.length > 2048) {
      return NextResponse.json({ error: "Payload too large." }, { status: 413 });
    }

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw);
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return NextResponse.json({ error: "Invalid JSON object payload." }, { status: 400 });
      }
    } catch {
      return NextResponse.json({ error: "Invalid JSON request." }, { status: 400 });
    }

    const action = body.action; // "verify" or "set"
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";

    if (!/^[0-9]{4,8}$/.test(pin)) {
      return NextResponse.json(
        { error: "PIN must be between 4 and 8 numeric digits." },
        { status: 400 }
      );
    }

    const alreadyHasPin = await hasHusbandPin(codeParam);

    if (action === "verify") {
      const auth = await authenticateHusbandPin(codeParam, ip, pin);
      if (auth.locked) {
        return NextResponse.json(
          { error: "Too many incorrect PIN attempts. Locked out for security." },
          { status: 429, headers: { "Retry-After": String(auth.retryAfterSeconds) } }
        );
      }
      if (!auth.authorized) {
        return NextResponse.json({ valid: false, error: "Incorrect PIN." }, { status: 401 });
      }
      return NextResponse.json({ valid: true });
    }

    // Set / update PIN
    if (alreadyHasPin) {
      const currentPin = typeof body.currentPin === "string" ? body.currentPin.trim() : "";
      const auth = await authenticateHusbandPin(codeParam, ip, currentPin);
      if (auth.locked) {
        return NextResponse.json(
          { error: "Too many incorrect PIN attempts. Locked out for security." },
          { status: 429, headers: { "Retry-After": String(auth.retryAfterSeconds) } }
        );
      }
      if (!auth.authorized) {
        return NextResponse.json({ error: "Current PIN is incorrect." }, { status: 401 });
      }
      await setHusbandPin(codeParam, pin);
      return NextResponse.json({ success: true, hasPin: true });
    } else {
      // First-time atomic enrollment
      const created = await setHusbandPinIfAbsent(codeParam, pin);
      if (!created) {
        return NextResponse.json(
          { error: "PIN has already been configured for this couple space." },
          { status: 409 }
        );
      }
      return NextResponse.json({ success: true, hasPin: true });
    }
  } catch (err: unknown) {
    console.error("POST /api/pin error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
