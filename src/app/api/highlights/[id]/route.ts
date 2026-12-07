import { NextRequest, NextResponse } from "next/server";
import { getSessionAccount } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { HighlightColor, HighlightStyle } from "@/lib/types";

const ALLOWED_COLORS = new Set<HighlightColor>(["amber", "blue", "green", "rose", "purple"]);
const ALLOWED_STYLES = new Set<HighlightStyle>(["highlight", "underline"]);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const account = await getSessionAccount();
  if (!account) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const body = await req.json();
    const sql = getSql();

    const [existing] = await sql<
      Array<{ color: HighlightColor; style: HighlightStyle; note: string }>
    >`
      SELECT color, style, note
      FROM public.reader_highlights
      WHERE id = ${id} AND account_id = ${account.id}
      LIMIT 1
    `;
    if (!existing) {
      return NextResponse.json({ error: "Vurgu bulunamadı." }, { status: 404 });
    }

    const color = ALLOWED_COLORS.has(body?.color) ? body.color : existing.color;
    const style = ALLOWED_STYLES.has(body?.style) ? body.style : existing.style;
    const note = typeof body?.note === "string" ? body.note : existing.note;

    await sql`
      UPDATE public.reader_highlights
      SET color = ${color}, style = ${style}, note = ${note}
      WHERE id = ${id} AND account_id = ${account.id}
    `;

    return NextResponse.json({ ok: true, color, style, note });
  } catch (err) {
    console.error("PATCH /api/highlights/[id] error:", err);
    return NextResponse.json({ error: "Vurgu güncellenemedi." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const account = await getSessionAccount();
  if (!account) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const sql = getSql();
    const deleted = await sql`
      DELETE FROM public.reader_highlights
      WHERE id = ${id} AND account_id = ${account.id}
      RETURNING id
    `;
    if (deleted.length === 0) {
      return NextResponse.json({ error: "Vurgu bulunamadı." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/highlights/[id] error:", err);
    return NextResponse.json({ error: "Vurgu silinemedi." }, { status: 500 });
  }
}
