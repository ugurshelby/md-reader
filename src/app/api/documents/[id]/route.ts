import { NextRequest, NextResponse } from "next/server";
import { getSessionAccount } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { countWords } from "@/lib/parsers";
import { DocumentStructuredData } from "@/lib/types";

export async function GET(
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
    const rows = await sql<
      Array<{
        id: string;
        title: string;
        filename: string;
        file_ext: string;
        mime_type: string;
        folder: string;
        file_size: number;
        content_text: string;
        content_html: string | null;
        structured_data: DocumentStructuredData;
        word_count: number;
        reading_time_min: number;
        reading_progress: number;
        is_starred: boolean;
        highlight_count: number;
        note_count: number;
        has_blob: boolean;
        last_opened_at: string | null;
        created_at: string;
        updated_at: string;
      }>
    >`
      SELECT
        d.id, d.title, d.filename, d.file_ext, d.mime_type, d.folder,
        d.file_size, d.content_text, d.content_html, d.structured_data,
        d.word_count, d.reading_time_min, d.reading_progress, d.is_starred,
        d.last_opened_at, d.created_at, d.updated_at,
        (SELECT count(*)::int FROM public.reader_highlights h WHERE h.document_id = d.id) AS highlight_count,
        (SELECT count(*)::int FROM public.reader_notes n WHERE n.document_id = d.id) AS note_count,
        EXISTS(SELECT 1 FROM public.reader_document_blobs b WHERE b.document_id = d.id) AS has_blob
      FROM public.reader_documents d
      WHERE d.id = ${id} AND d.account_id = ${account.id}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: "Belge bulunamadı." }, { status: 404 });
    }

    // Update last_opened_at asynchronously without slowing down response
    sql`
      UPDATE public.reader_documents
      SET last_opened_at = now()
      WHERE id = ${id} AND account_id = ${account.id}
    `.catch(() => {});

    const r = rows[0];
    return NextResponse.json({
      document: {
        id: r.id,
        title: r.title,
        filename: r.filename,
        fileExt: r.file_ext,
        mimeType: r.mime_type,
        folder: r.folder,
        fileSize: r.file_size,
        contentText: r.content_text,
        contentHtml: r.content_html,
        structuredData: r.structured_data,
        wordCount: r.word_count,
        readingTimeMin: r.reading_time_min,
        readingProgress: Number(r.reading_progress) || 0,
        isStarred: r.is_starred,
        highlightCount: r.highlight_count,
        noteCount: r.note_count,
        hasBlob: r.has_blob,
        lastOpenedAt: r.last_opened_at,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      },
    });
  } catch (err) {
    console.error("GET /api/documents/[id] error:", err);
    return NextResponse.json({ error: "Belge okunamadı." }, { status: 500 });
  }
}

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
        id: string;
        title: string;
        folder: string;
        is_starred: boolean;
        reading_progress: number;
        content_text: string;
        word_count: number;
        reading_time_min: number;
      }>
    >`
      SELECT id, title, folder, is_starred, reading_progress, content_text, word_count, reading_time_min
      FROM public.reader_documents
      WHERE id = ${id} AND account_id = ${account.id}
      LIMIT 1
    `;

    if (!existing) {
      return NextResponse.json({ error: "Belge bulunamadı." }, { status: 404 });
    }

    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 200)
        : existing.title;
    const folder =
      typeof body.folder === "string" && body.folder.trim()
        ? body.folder.trim().slice(0, 80)
        : existing.folder;
    const isStarred =
      typeof body.isStarred === "boolean" ? body.isStarred : existing.is_starred;
    const readingProgress =
      typeof body.readingProgress === "number"
        ? Math.min(100, Math.max(0, body.readingProgress))
        : existing.reading_progress;

    let contentText = existing.content_text;
    let wordCount = existing.word_count;
    let readingTimeMin = existing.reading_time_min;

    if (typeof body.contentText === "string") {
      contentText = body.contentText;
      wordCount = countWords(contentText);
      readingTimeMin = Math.max(1, Math.ceil(wordCount / 220));
    }

    await sql`
      UPDATE public.reader_documents
      SET title = ${title},
          folder = ${folder},
          is_starred = ${isStarred},
          reading_progress = ${readingProgress},
          content_text = ${contentText},
          word_count = ${wordCount},
          reading_time_min = ${readingTimeMin}
      WHERE id = ${id} AND account_id = ${account.id}
    `;

    return NextResponse.json({
      ok: true,
      title,
      folder,
      isStarred,
      readingProgress,
      wordCount,
      readingTimeMin,
    });
  } catch (err) {
    console.error("PATCH /api/documents/[id] error:", err);
    return NextResponse.json({ error: "Belge güncellenemedi." }, { status: 500 });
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
      DELETE FROM public.reader_documents
      WHERE id = ${id} AND account_id = ${account.id}
      RETURNING id
    `;
    if (deleted.length === 0) {
      return NextResponse.json({ error: "Belge bulunamadı." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/documents/[id] error:", err);
    return NextResponse.json({ error: "Belge silinemedi." }, { status: 500 });
  }
}
