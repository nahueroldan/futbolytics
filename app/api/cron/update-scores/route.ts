import { NextResponse } from "next/server";

// Vercel Cron: runs every 5 minutes per vercel.json
// TODO: Implement live score update logic
export async function GET() {
  return NextResponse.json({ message: "cron placeholder" });
}
