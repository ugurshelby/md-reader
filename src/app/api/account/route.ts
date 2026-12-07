import { NextRequest, NextResponse } from "next/server";
import { getSessionAccount, hashPin, verifyPin } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { DEFAULT_READER_SETTINGS, ReaderSettings } from "@/lib/types";

export async function PATCH(req: NextRequest) {
  const account = await getSessionAccount();
  if (!account) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const sql = getSql();

    // Optional PIN change
    if (body.newPin !== undefined) {
      const currentPin = String(body.currentPin ?? "").trim();
      const newPin = String(body.newPin ?? "").trim();
      if (!/^\d{4,8}$/.test(newPin)) {
        return NextResponse.json(
          { error: "Yeni PIN 4 ile 8 hane arasında rakamlardan oluşmalıdır." },
          { status: 400 }
        );
      }

      const [existing] = await sql<Array<{ pin_hash: string; pin_salt: string }>>`
        SELECT pin_hash, pin_salt FROM public.reader_accounts WHERE id = ${account.id}
      `;
      if (!existing || !verifyPin(currentPin, existing.pin_hash, existing.pin_salt)) {
        return NextResponse.json(
          { error: "Mevcut PIN doğrulanamadı." },
          { status: 403 }
        );
      }

      const { salt, hash } = hashPin(newPin);
      await sql`
        UPDATE public.reader_accounts
        SET pin_hash = ${hash}, pin_salt = ${salt}
        WHERE id = ${account.id}
      `;
    }

    const nextDisplayName =
      typeof body.displayName === "string" && body.displayName.trim().length > 0
        ? body.displayName.trim().slice(0, 60)
        : account.displayName;

    const nextSettings: ReaderSettings = {
      ...DEFAULT_READER_SETTINGS,
      ...account.settings,
      ...(body.settings && typeof body.settings === "object" ? body.settings : {}),
    };

    await sql`
      UPDATE public.reader_accounts
      SET display_name = ${nextDisplayName},
          settings = ${sql.json(JSON.parse(JSON.stringify(nextSettings)))}
      WHERE id = ${account.id}
    `;

    return NextResponse.json({
      account: {
        id: account.id,
        displayName: nextDisplayName,
        settings: nextSettings,
      },
    });
  } catch (err) {
    console.error("PATCH /api/account error:", err);
    return NextResponse.json(
      { error: "Hesap ayarları güncellenemedi." },
      { status: 500 }
    );
  }
}
