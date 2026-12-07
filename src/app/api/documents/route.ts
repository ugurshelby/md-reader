import { NextRequest, NextResponse } from "next/server";
import { getSessionAccount } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { countWords, parseUploadedFile } from "@/lib/parsers";
import { DocumentListItem } from "@/lib/types";

export async function GET(req: NextRequest) {
  const account = await getSessionAccount();
  if (!account) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  try {
    const sql = getSql();
    const q = (req.nextUrl.searchParams.get("q") || "").trim();

    const rows = q
      ? await sql<
          Array<{
            id: string;
            title: string;
            filename: string;
            file_ext: string;
            mime_type: string;
            folder: string;
            file_size: number;
            word_count: number;
            reading_time_min: number;
            reading_progress: number;
            is_starred: boolean;
            highlight_count: number;
            note_count: number;
            last_opened_at: string | null;
            created_at: string;
            updated_at: string;
          }>
        >`
          SELECT
            d.id, d.title, d.filename, d.file_ext, d.mime_type, d.folder,
            d.file_size, d.word_count, d.reading_time_min, d.reading_progress,
            d.is_starred, d.last_opened_at, d.created_at, d.updated_at,
            (SELECT count(*)::int FROM public.reader_highlights h WHERE h.document_id = d.id) AS highlight_count,
            (SELECT count(*)::int FROM public.reader_notes n WHERE n.document_id = d.id) AS note_count
          FROM public.reader_documents d
          WHERE d.account_id = ${account.id}
            AND (
              d.title ILIKE ${"%" + q + "%"}
              OR d.filename ILIKE ${"%" + q + "%"}
              OR d.folder ILIKE ${"%" + q + "%"}
              OR d.content_text ILIKE ${"%" + q + "%"}
            )
          ORDER BY d.is_starred DESC, d.folder ASC, d.title DESC
        `
      : await sql<
          Array<{
            id: string;
            title: string;
            filename: string;
            file_ext: string;
            mime_type: string;
            folder: string;
            file_size: number;
            word_count: number;
            reading_time_min: number;
            reading_progress: number;
            is_starred: boolean;
            highlight_count: number;
            note_count: number;
            last_opened_at: string | null;
            created_at: string;
            updated_at: string;
          }>
        >`
          SELECT
            d.id, d.title, d.filename, d.file_ext, d.mime_type, d.folder,
            d.file_size, d.word_count, d.reading_time_min, d.reading_progress,
            d.is_starred, d.last_opened_at, d.created_at, d.updated_at,
            (SELECT count(*)::int FROM public.reader_highlights h WHERE h.document_id = d.id) AS highlight_count,
            (SELECT count(*)::int FROM public.reader_notes n WHERE n.document_id = d.id) AS note_count
          FROM public.reader_documents d
          WHERE d.account_id = ${account.id}
          ORDER BY d.folder ASC, d.title DESC
        `;

    const documents: DocumentListItem[] = rows.map((r) => ({
      id: r.id,
      title: r.title,
      filename: r.filename,
      fileExt: r.file_ext,
      mimeType: r.mime_type,
      folder: r.folder,
      fileSize: r.file_size,
      wordCount: r.word_count,
      readingTimeMin: r.reading_time_min,
      readingProgress: Number(r.reading_progress) || 0,
      isStarred: r.is_starred,
      highlightCount: r.highlight_count,
      noteCount: r.note_count,
      lastOpenedAt: r.last_opened_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    return NextResponse.json({ documents });
  } catch (err) {
    console.error("GET /api/documents error:", err);
    return NextResponse.json(
      { error: "Belgeler yüklenemedi." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const account = await getSessionAccount();
  if (!account) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    const sql = getSql();

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const folderRaw = formData.get("folder");
      const folder =
        typeof folderRaw === "string" && folderRaw.trim().length > 0
          ? folderRaw.trim().slice(0, 80)
          : "Yüklenenler";

      if (!(file instanceof File)) {
        return NextResponse.json({ error: "Dosya bulunamadı." }, { status: 400 });
      }

      if (file.size > 20 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Dosya boyutu en fazla 20 MB olabilir." },
          { status: 413 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const parsed = await parseUploadedFile(file.name, file.type, buffer);

      const [inserted] = await sql<Array<{ id: string; created_at: string; updated_at: string }>>`
        INSERT INTO public.reader_documents (
          account_id, title, filename, file_ext, mime_type, folder,
          file_size, content_text, content_html, structured_data,
          word_count, reading_time_min, last_opened_at
        )
        VALUES (
          ${account.id}, ${parsed.title}, ${file.name}, ${parsed.fileExt},
          ${parsed.mimeType}, ${folder}, ${file.size}, ${parsed.contentText},
          ${parsed.contentHtml},
          ${parsed.structuredData ? sql.json(JSON.parse(JSON.stringify(parsed.structuredData))) : null},
          ${parsed.wordCount}, ${parsed.readingTimeMin}, now()
        )
        RETURNING id, created_at, updated_at
      `;

      if (parsed.shouldStoreBlob) {
        await sql`
          INSERT INTO public.reader_document_blobs (document_id, data)
          VALUES (${inserted.id}, ${buffer})
        `;
      }

      return NextResponse.json(
        {
          document: {
            id: inserted.id,
            title: parsed.title,
            filename: file.name,
            fileExt: parsed.fileExt,
            mimeType: parsed.mimeType,
            folder,
            fileSize: file.size,
            contentText: parsed.contentText,
            contentHtml: parsed.contentHtml,
            structuredData: parsed.structuredData,
            wordCount: parsed.wordCount,
            readingTimeMin: parsed.readingTimeMin,
            readingProgress: 0,
            isStarred: false,
            highlightCount: 0,
            noteCount: 0,
            hasBlob: parsed.shouldStoreBlob,
            lastOpenedAt: inserted.created_at,
            createdAt: inserted.created_at,
            updatedAt: inserted.updated_at,
          },
        },
        { status: 201 }
      );
    }

    // JSON quick-create markdown document
    const body = await req.json();
    const title = String(body?.title ?? "Adsız Belge").trim() || "Adsız Belge";
    const folder = String(body?.folder ?? "Kişisel").trim() || "Kişisel";
    const contentText = String(body?.contentText ?? `# ${title}\n\n`);
    const wordCount = countWords(contentText);
    const filename = `${title.toLowerCase().replace(/[^a-z0-9ğüşöçı]+/gi, "-")}.md`;

    const [inserted] = await sql<Array<{ id: string; created_at: string; updated_at: string }>>`
      INSERT INTO public.reader_documents (
        account_id, title, filename, file_ext, mime_type, folder,
        file_size, content_text, word_count, reading_time_min, last_opened_at
      )
      VALUES (
        ${account.id}, ${title}, ${filename}, 'md', 'text/markdown', ${folder},
        ${Buffer.byteLength(contentText, "utf8")}, ${contentText}, ${wordCount},
        ${Math.max(1, Math.ceil(wordCount / 220))}, now()
      )
      RETURNING id, created_at, updated_at
    `;

    return NextResponse.json(
      {
        document: {
          id: inserted.id,
          title,
          filename,
          fileExt: "md",
          mimeType: "text/markdown",
          folder,
          fileSize: Buffer.byteLength(contentText, "utf8"),
          contentText,
          contentHtml: null,
          structuredData: null,
          wordCount,
          readingTimeMin: Math.max(1, Math.ceil(wordCount / 220)),
          readingProgress: 0,
          isStarred: false,
          highlightCount: 0,
          noteCount: 0,
          hasBlob: false,
          lastOpenedAt: inserted.created_at,
          createdAt: inserted.created_at,
          updatedAt: inserted.updated_at,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/documents error:", err);
    return NextResponse.json(
      { error: "Dosya işlenemedi veya kaydedilemedi." },
      { status: 500 }
    );
  }
}
