import { NextResponse } from "next/server";
import { getSessionAccount } from "@/lib/auth";
import { getSql } from "@/lib/db";

export async function GET() {
  try {
    const account = await getSessionAccount();
    if (account) {
      return NextResponse.json({ authenticated: true, account });
    }

    const sql = getSql();
    const rows = await sql<Array<{ display_name: string }>>`
      SELECT display_name FROM public.reader_accounts LIMIT 1
    `;
    return NextResponse.json({
      authenticated: false,
      displayName: rows[0]?.display_name ?? "Okuyucu",
    });
  } catch (err) {
    console.error("GET /api/auth/status error:", err);
    return NextResponse.json(
      { error: "Veritabanı bağlantısı kurulamadı." },
      { status: 500 }
    );
  }
}
