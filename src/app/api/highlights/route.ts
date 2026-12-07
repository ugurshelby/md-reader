import { NextRequest, NextResponse } from "next/server";
import { getSessionAccount } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { HighlightColor, HighlightItem, HighlightStyle } from "@/lib/types";

const ALLOWED_COLORS = new Set<HighlightColor>(["amber", "blue", "green", "rose", "purple"]);
const ALLOWED_STYLES = new Set<HighlightStyle>(["highlight", "underline"]);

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
            document_id: string;
            document_title: string;
            quote_text: string;
            prefix_text: string;
            suffix_text: string;
            color: HighlightColor;
            style: HighlightStyle;
            note: string;
            created_at: string;
            updated_at: string;
          }>
        >`
          SELECT h.id, h.document_id, d.title AS document_title, h.quote_text,
                 h.prefix_text, h.suffix_text, h.color, h.style, h.note,
                 h.created_at, h.updated_at
          FROM public.reader_highlights h
          JOIN public.reader_documents d ON d.id = h.document_id
          WHERE h.account_id = ${account.id} AND h.document_id = ${documentId}
          ORDER BY h.created_at ASC
        `
      : await sql<
          Array<{
            id: string;
            document_id: string;
            document_title: string;
            quote_text: string;
            prefix_text: string;
            suffix_text: string;
            color: HighlightColor;
            style: HighlightStyle;
            note: string;
            created_at: string;
            updated_at: string;
          }>
        >`
          SELECT h.id, h.document_id, d.title AS document_title, h.quote_text,
                 h.prefix_text, h.suffix_text, h.color, h.style, h.note,
                 h.created_at, h.updated_at
          FROM public.reader_highlights h
          JOIN public.reader_documents d ON d.id = h.document_id
          WHERE h.account_id = ${account.id}
          ORDER BY h.created_at DESC
          LIMIT 300
        `;

    const highlights: HighlightItem[] = rows.map((r) => ({
      id: r.id,
      documentId: r.document_id,
      documentTitle: r.document_title,
      quoteText: r.quote_text,
      prefixText: r.prefix_text,
      suffixText: r.suffix_text,
      color: r.color,
      style: r.style,
      note: r.note,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    return NextResponse.json({ highlights });
  } catch (err) {
    console.error("GET /api/highlights error:", err);
    return NextResponse.json({ error: "Vurgular yüklenemedi." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const account = await getSessionAccount();
  if (!account) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const documentId = String(body?.documentId ?? "").trim();
    const quoteText = String(body?.quoteText ?? "").trim();
    const prefixText = String(body?.prefixText ?? "").slice(-80);
    const suffixText = String(body?.suffixText ?? "").slice(0, 80);
    const color: HighlightColor = ALLOWED_COLORS.has(body?.color) ? body.color : "amber";
    const style: HighlightStyle = ALLOWED_STYLES.has(body?.style) ? body.style : "highlight";
    const note = String(body?.note ?? "").trim();

    if (!documentId || !quoteText) {
      return NextResponse.json(
        { error: "Belge kimliği ve vurgulanacak metin gereklidir." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const [doc] = await sql<Array<{ id: string; title: string }>>`
      SELECT id, title FROM public.reader_documents
      WHERE id = ${documentId} AND account_id = ${account.id}
      LIMIT 1
    `;
    if (!doc) {
      return NextResponse.json({ error: "Belge bulunamadı." }, { status: 404 });
    }

    const [created] = await sql<
      Array<{
        id: string;
        created_at: string;
        updated_at: string;
      }>
    >`
      INSERT INTO public.reader_highlights (
        account_id, document_id, quote_text, prefix_text, suffix_text, color, style, note
      )
      VALUES (
        ${account.id}, ${documentId}, ${quoteText}, ${prefixText}, ${suffixText},
        ${color}, ${style}, ${note}
      )
      RETURNING id, created_at, updated_at
    `;

    return NextResponse.json(
      {
        highlight: {
          id: created.id,
          documentId,
          documentTitle: doc.title,
          quoteText,
          prefixText,
          suffixText,
          color,
          style,
          note,
          createdAt: created.created_at,
          updatedAt: created.updated_at,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/highlights error:", err);
    return NextResponse.json({ error: "Vurgu kaydedilemedi." }, { status: 500 });
  }
}
