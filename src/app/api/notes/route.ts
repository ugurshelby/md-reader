import { NextRequest, NextResponse } from "next/server";
import { getSessionAccount } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { NoteItem } from "@/lib/types";

export async function GET(req: NextRequest) {
  const account = await getSessionAccount();
  if (!account) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  try {
    const sql = getSql();
    const documentId = req.nextUrl.searchParams.get("documentId");

    const rows = documentId
      ? await sql<
          Array<{
            id: string;
            document_id: string | null;
            document_title: string | null;
            title: string;
            content: string;
            tags: string[];
            is_pinned: boolean;
            created_at: string;
            updated_at: string;
          }>
        >`
          SELECT n.id, n.document_id, d.title AS document_title, n.title,
                 n.content, n.tags, n.is_pinned, n.created_at, n.updated_at
          FROM public.reader_notes n
          LEFT JOIN public.reader_documents d ON d.id = n.document_id
          WHERE n.account_id = ${account.id} AND n.document_id = ${documentId}
          ORDER BY n.is_pinned DESC, n.updated_at DESC
        `
      : await sql<
          Array<{
            id: string;
            document_id: string | null;
            document_title: string | null;
            title: string;
            content: string;
            tags: string[];
            is_pinned: boolean;
            created_at: string;
            updated_at: string;
          }>
        >`
          SELECT n.id, n.document_id, d.title AS document_title, n.title,
                 n.content, n.tags, n.is_pinned, n.created_at, n.updated_at
          FROM public.reader_notes n
          LEFT JOIN public.reader_documents d ON d.id = n.document_id
          WHERE n.account_id = ${account.id}
          ORDER BY n.is_pinned DESC, n.updated_at DESC
        `;

    const notes: NoteItem[] = rows.map((r) => ({
      id: r.id,
      documentId: r.document_id,
      documentTitle: r.document_title,
      title: r.title,
      content: r.content,
      tags: Array.isArray(r.tags) ? r.tags : [],
      isPinned: r.is_pinned,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    return NextResponse.json({ notes });
  } catch (err) {
    console.error("GET /api/notes error:", err);
    return NextResponse.json({ error: "Notlar yüklenemedi." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const account = await getSessionAccount();
  if (!account) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const title = String(body?.title ?? "Yeni Not").trim() || "Yeni Not";
    const content = String(body?.content ?? "");
    const documentId =
      typeof body?.documentId === "string" && body.documentId.trim()
        ? body.documentId.trim()
        : null;
    const tags: string[] = Array.isArray(body?.tags)
      ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 12)
      : [];
    const isPinned = Boolean(body?.isPinned);

    const sql = getSql();
    let documentTitle: string | null = null;
    if (documentId) {
      const [doc] = await sql<Array<{ title: string }>>`
        SELECT title FROM public.reader_documents
        WHERE id = ${documentId} AND account_id = ${account.id}
        LIMIT 1
      `;
      if (!doc) {
        return NextResponse.json({ error: "Bağlı belge bulunamadı." }, { status: 404 });
      }
      documentTitle = doc.title;
    }

    const [created] = await sql<
      Array<{ id: string; created_at: string; updated_at: string }>
    >`
      INSERT INTO public.reader_notes (account_id, document_id, title, content, tags, is_pinned)
      VALUES (${account.id}, ${documentId}, ${title}, ${content}, ${tags}, ${isPinned})
      RETURNING id, created_at, updated_at
    `;

    return NextResponse.json(
      {
        note: {
          id: created.id,
          documentId,
          documentTitle,
          title,
          content,
          tags,
          isPinned,
          createdAt: created.created_at,
          updatedAt: created.updated_at,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/notes error:", err);
    return NextResponse.json({ error: "Not oluşturulamadı." }, { status: 500 });
  }
}
