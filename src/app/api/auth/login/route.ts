import { NextRequest, NextResponse } from "next/server";
import { attachSessionCookie, verifyPin } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { DEFAULT_READER_SETTINGS, ReaderSettings } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const pin = String(body?.pin ?? "").trim();

    if (!pin || pin.length < 4 || pin.length > 8) {
      return NextResponse.json(
        { error: "Lütfen geçerli bir PIN girin." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const rows = await sql<
      Array<{
        id: string;
        display_name: string;
        pin_hash: string;
        pin_salt: string;
        settings: Partial<ReaderSettings> | null;
      }>
    >`
      SELECT id, display_name, pin_hash, pin_salt, settings
      FROM public.reader_accounts
      LIMIT 1
    `;

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Kişisel hesap henüz oluşturulmamış." },
        { status: 404 }
      );
    }

    const account = rows[0];
    const ok = verifyPin(pin, account.pin_hash, account.pin_salt);
    if (!ok) {
      return NextResponse.json({ error: "PIN hatalı." }, { status: 401 });
    }

    const res = NextResponse.json({
      authenticated: true,
      account: {
        id: account.id,
        displayName: account.display_name,
        settings: { ...DEFAULT_READER_SETTINGS, ...(account.settings ?? {}) },
      },
    });
    attachSessionCookie(res, account.id);
    return res;
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json({ error: "Giriş yapılamadı." }, { status: 500 });
  }
}
