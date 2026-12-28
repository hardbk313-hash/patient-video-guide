import { NextResponse } from "next/server";
import { isStaffRequest, staffAuthReady } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return NextResponse.json({
    ready: await staffAuthReady(),
    authenticated: await isStaffRequest(request),
  });
}
