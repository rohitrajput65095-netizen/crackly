import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    app: "Crackly",
    phase: "Phase 1 - Foundation",
    timestamp: new Date().toISOString(),
  });
}