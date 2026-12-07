import { NextRequest, NextResponse } from "next/server";
import { getSessionAccount } from "@/lib/auth";
import { getSql } from "@/lib/db";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const account = await getSessionAccount();
  if (!account) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  const { id } = await context.params;
  const download = req.nextUrl.searchParams.get("download") === "1";

  try {
    const sql = getSql();
    const rows = await sql<
      Array<{
        filename: string;
        mime_type: string;
        content_text: string;
        data: Buffer | null;
      }>
    >`
      SELECT d.filename, d.mime_type, d.content_text, b.data
      FROM public.reader_documents d
      LEFT JOIN public.reader_document_blobs b ON b.document_id = d.id
      WHERE d.id = ${id} AND d.account_id = ${account.id}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: "Dosya bulunamadı." }, { status: 404 });
    }

    const row = rows[0];
    const body = row.data ? new Uint8Array(row.data) : new TextEncoder().encode(row.content_text);
    const safeFilename = encodeURIComponent(row.filename);
    const disposition = download ? "attachment" : "inline";

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": row.mime_type || "application/octet-stream",
        "Content-Disposition": `${disposition}; filename*=UTF-8''${safeFilename}`,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (err) {
    console.error("GET /api/documents/[id]/file error:", err);
    return NextResponse.json({ error: "Dosya indirilemedi." }, { status: 500 });
  }
}
