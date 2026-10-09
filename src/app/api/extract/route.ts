import { NextRequest, NextResponse } from "next/server";
import { extractProductMetadata } from "@/lib/extractor";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { url } = body;

    if (!url || typeof url !== "string") {
      return NextResponse.json(
        { error: "A valid product URL is required." },
        { status: 400 }
      );
    }

    const data = await extractProductMetadata(url);
    return NextResponse.json(data);
  } catch (error) {
    console.error("API extract error:", error);
    return NextResponse.json(
      { error: "Failed to extract product details from this link." },
      { status: 500 }
    );
  }
}
