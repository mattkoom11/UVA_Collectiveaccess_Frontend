import { NextRequest, NextResponse } from "next/server";
import { buildCatalog } from "@/lib/catalog";
import { setCAGarmentsCache } from "@/lib/garments";
import { verifyAdminSession } from "@/lib/adminAuth";

export async function POST(req: NextRequest) {
  if (!verifyAdminSession(req)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await buildCatalog();
    // Keep the last good catalog rather than replacing it with one that would
    // empty the site or publish text that looks like an email address.
    if (result.emailLike.length) {
      return NextResponse.json(
        { ok: false, error: `Email-like text found in: ${result.emailLike.join(", ")}` },
        { status: 422 }
      );
    }
    if (!result.garments.length) {
      return NextResponse.json(
        { ok: false, error: `No public record has a photo or model yet (${result.publicCount} public).` },
        { status: 422 }
      );
    }
    setCAGarmentsCache(result.garments);
    return NextResponse.json({
      ok: true,
      count: result.garments.length,
      publicCount: result.publicCount,
      withoutMedia: result.withoutMedia.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
