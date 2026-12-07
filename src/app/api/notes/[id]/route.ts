import { NextRequest, NextResponse } from "next/server";
import { getSessionAccount } from "@/lib/auth";
import { getSql } from "@/lib/db";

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
      Array<{
        title: string;
        content: string;
        tags: string[];
        is_pinned: boolean;
      }>
    >`
      SELECT title, content, tags, is_pinned
      FROM public.reader_notes
      WHERE id = ${id} AND account_id = ${account.id}
      LIMIT 1
    `;
    if (!existing) {
      return NextResponse.json({ error: "Not bulunamadı." }, { status: 404 });
    }

    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 160)
        : existing.title;
    const content = typeof body.content === "string" ? body.content : existing.content;
    const tags = Array.isArray(body.tags)
      ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 12)
      : existing.tags;
    const isPinned =
      typeof body.isPinned === "boolean" ? body.isPinned : existing.is_pinned;

    await sql`
      UPDATE public.reader_notes
      SET title = ${title}, content = ${content}, tags = ${tags}, is_pinned = ${isPinned}
      WHERE id = ${id} AND account_id = ${account.id}
    `;

    return NextResponse.json({ ok: true, title, content, tags, isPinned });
  } catch (err) {
    console.error("PATCH /api/notes/[id] error:", err);
    return NextResponse.json({ error: "Not güncellenemedi." }, { status: 500 });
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
      DELETE FROM public.reader_notes
      WHERE id = ${id} AND account_id = ${account.id}
      RETURNING id
    `;
    if (deleted.length === 0) {
      return NextResponse.json({ error: "Not bulunamadı." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/notes/[id] error:", err);
    return NextResponse.json({ error: "Not silinemedi." }, { status: 500 });
  }
}
