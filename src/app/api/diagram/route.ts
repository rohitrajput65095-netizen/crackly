import { NextResponse } from "next/server";
import { fetchFreeTextbookDiagram } from "@/lib/freeDiagram";
import { DiagramRequestSchema } from "@/types/lesson";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = DiagramRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Invalid diagram request parameters." },
      { status: 400 }
    );
  }

  try {
    const result = await fetchFreeTextbookDiagram(parsed.data);
    if (!result) {
      return NextResponse.json({
        ok: false,
        notFound: true,
        message: "Is topic ka verified 2D diagram available nahi hai.",
      });
    }
    return NextResponse.json({
      ok: true,
      model: result.model,
      mimeType: result.mimeType,
      imageDataUrl: result.imageDataUrl,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Diagram load nahi ho paaya. Ek baar Retry dabao.";
    return NextResponse.json({ ok: false, message }, { status: 502 });
  }
}