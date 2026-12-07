import path from "node:path";
import * as XLSX from "xlsx";
import mammoth from "mammoth";
import { DocumentStructuredData, SpreadsheetSheet } from "./types";

export interface ParsedDocumentResult {
  title: string;
  fileExt: string;
  mimeType: string;
  contentText: string;
  contentHtml: string | null;
  structuredData: DocumentStructuredData;
  wordCount: number;
  readingTimeMin: number;
  shouldStoreBlob: boolean;
}

const MAX_SHEET_ROWS = 2000;

export function countWords(text: string): number {
  const cleaned = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#*_`>\[\]()|-]/g, " ")
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 80);
}

/**
 * Strips scripts, iframes, style tags, inline event handlers, and javascript: URIs
 * from mammoth-generated DOCX HTML while keeping clean semantic document structure.
 */
export function sanitizeDocumentHtml(rawHtml: string): string {
  let clean = rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?<\/object>/gi, "")
    .replace(/<embed[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*["']\s*javascript:[^"']*["']/gi, '$1="#"');

  // Attach deterministic IDs to headings so TOC works for DOCX too
  const usedIds = new Map<string, number>();
  clean = clean.replace(/<(h[1-6])([^>]*)>([\s\S]*?)<\/\1>/gi, (_, tag, attrs, inner) => {
    const plain = inner.replace(/<[^>]+>/g, "").trim();
    const base = slugifyHeading(plain) || "bolum";
    const count = usedIds.get(base) ?? 0;
    usedIds.set(base, count + 1);
    const id = count === 0 ? base : `${base}-${count}`;
    if (/\sid=/.test(attrs)) {
      return `<${tag}${attrs}>${inner}</${tag}>`;
    }
    return `<${tag} id="${id}"${attrs}>${inner}</${tag}>`;
  });

  return clean;
}

export function detectFileFormat(
  filename: string,
  mimeType: string,
  buffer: Buffer
): { ext: string; mime: string } {
  const rawExt = path.extname(filename).toLowerCase().replace(/^\./, "");

  // Magic byte detection first for binary documents
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString("ascii") === "%PDF") {
    return { ext: "pdf", mime: "application/pdf" };
  }

  if (rawExt === "docx" || mimeType.includes("wordprocessingml")) {
    return {
      ext: "docx",
      mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
  }

  if (rawExt === "xlsx" || mimeType.includes("spreadsheetml")) {
    return {
      ext: "xlsx",
      mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  }

  if (rawExt === "xls" || mimeType === "application/vnd.ms-excel") {
    return { ext: "xls", mime: "application/vnd.ms-excel" };
  }

  if (rawExt === "csv" || mimeType === "text/csv") {
    return { ext: "csv", mime: "text/csv" };
  }

  if (rawExt === "pdf" || mimeType === "application/pdf") {
    return { ext: "pdf", mime: "application/pdf" };
  }

  if (["md", "mdx", "markdown"].includes(rawExt) || mimeType === "text/markdown") {
    return { ext: "md", mime: "text/markdown" };
  }

  if (rawExt === "json" || mimeType === "application/json") {
    return { ext: "json", mime: "application/json" };
  }

  return { ext: rawExt || "txt", mime: mimeType || "text/plain" };
}

function extractMarkdownTitle(content: string, fallback: string): string {
  const match = content.match(/^#\s+(.+)$/m);
  if (match && match[1]) {
    return match[1].trim().replace(/\*\*/g, "");
  }
  return fallback.replace(/\.[^.]+$/, "");
}

export async function parseUploadedFile(
  filename: string,
  mimeType: string,
  buffer: Buffer
): Promise<ParsedDocumentResult> {
  const { ext, mime } = detectFileFormat(filename, mimeType, buffer);
  const baseName = filename.replace(/\.[^.]+$/, "");

  // 1. Word (.docx)
  if (ext === "docx") {
    const [htmlRes, textRes] = await Promise.all([
      mammoth.convertToHtml({ buffer }),
      mammoth.extractRawText({ buffer }),
    ]);
    const sanitizedHtml = sanitizeDocumentHtml(htmlRes.value);
    const plainText = textRes.value.trim();
    const h1Match = sanitizedHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = h1Match
      ? h1Match[1].replace(/<[^>]+>/g, "").trim() || baseName
      : baseName;
    const wordCount = countWords(plainText);
    return {
      title,
      fileExt: "docx",
      mimeType: mime,
      contentText: plainText,
      contentHtml: sanitizedHtml,
      structuredData: null,
      wordCount,
      readingTimeMin: Math.max(1, Math.ceil(wordCount / 220)),
      shouldStoreBlob: true,
    };
  }

  // 2. Excel / Spreadsheets (.xlsx, .xls, .csv)
  if (ext === "xlsx" || ext === "xls" || ext === "csv") {
    const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
    const sheets: SpreadsheetSheet[] = [];
    const textParts: string[] = [];

    for (const sheetName of workbook.SheetNames) {
      const ws = workbook.Sheets[sheetName];
      if (!ws) continue;
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        defval: "",
        blankrows: false,
      });

      if (matrix.length === 0) {
        sheets.push({ name: sheetName, headers: [], rows: [], totalRows: 0 });
        continue;
      }

      const formatCell = (val: unknown): string => {
        if (val === null || val === undefined) return "";
        if (val instanceof Date) return val.toISOString().slice(0, 10);
        return String(val);
      };

      const maxCols = Math.max(
        ...matrix.slice(0, 50).map((r) => (Array.isArray(r) ? r.length : 0)),
        1
      );
      const rawHeader = Array.isArray(matrix[0]) ? matrix[0] : [];
      const headers = Array.from({ length: maxCols }, (_, i) => {
        const cell = formatCell(rawHeader[i]).trim();
        return cell || `Sütun ${i + 1}`;
      });

      const bodyRows = matrix.slice(1, MAX_SHEET_ROWS + 1).map((row) =>
        Array.from({ length: maxCols }, (_, i) =>
          formatCell(Array.isArray(row) ? row[i] : "")
        )
      );

      sheets.push({
        name: sheetName,
        headers,
        rows: bodyRows,
        totalRows: Math.max(0, matrix.length - 1),
      });

      textParts.push(
        `## ${sheetName}\n${headers.join(" | ")}\n${bodyRows
          .slice(0, 80)
          .map((r) => r.join(" | "))
          .join("\n")}`
      );
    }

    const contentText = textParts.join("\n\n");
    const wordCount = countWords(contentText);

    return {
      title: baseName,
      fileExt: ext,
      mimeType: mime,
      contentText,
      contentHtml: null,
      structuredData: { kind: "spreadsheet", sheets },
      wordCount,
      readingTimeMin: Math.max(1, Math.ceil(wordCount / 220)),
      shouldStoreBlob: true,
    };
  }

  // 3. PDF (.pdf)
  if (ext === "pdf") {
    let extractedText = "";
    let pageCount = 1;
    let pdfTitle: string | undefined;
    let pdfAuthor: string | undefined;

    try {
      // Dynamic import avoids pdf-parse loading its test fixture at module eval time
      const pdfParseModule = await import("pdf-parse/lib/pdf-parse.js");
      const pdfParse = pdfParseModule.default || pdfParseModule;
      const parsed = await pdfParse(buffer);
      extractedText = (parsed.text || "").trim();
      pageCount = parsed.numpages || 1;
      pdfTitle = parsed.info?.Title ? String(parsed.info.Title).trim() : undefined;
      pdfAuthor = parsed.info?.Author ? String(parsed.info.Author).trim() : undefined;
    } catch {
      extractedText =
        "Bu PDF dosyasından otomatik metin çıkarılamadı (taranmış veya görsel ağırlıklı olabilir). Orijinal PDF görünümünden okuyabilirsiniz.";
    }

    const title = pdfTitle && pdfTitle.length > 2 && pdfTitle.length < 140 ? pdfTitle : baseName;
    const wordCount = countWords(extractedText);

    return {
      title,
      fileExt: "pdf",
      mimeType: mime,
      contentText: extractedText,
      contentHtml: null,
      structuredData: {
        kind: "pdf",
        pageCount,
        info: { title: pdfTitle, author: pdfAuthor },
      },
      wordCount,
      readingTimeMin: Math.max(1, Math.ceil(wordCount / 220)),
      shouldStoreBlob: true,
    };
  }

  // 4. Markdown / Plain Text / JSON
  let rawText = buffer.toString("utf8");
  if (ext === "json") {
    try {
      rawText = "```json\n" + JSON.stringify(JSON.parse(rawText), null, 2) + "\n```";
    } catch {
      rawText = "```json\n" + rawText + "\n```";
    }
  }

  const title = ext === "md" ? extractMarkdownTitle(rawText, filename) : baseName;
  const wordCount = countWords(rawText);

  return {
    title,
    fileExt: ext === "json" ? "md" : ext,
    mimeType: mime,
    contentText: rawText,
    contentHtml: null,
    structuredData: null,
    wordCount,
    readingTimeMin: Math.max(1, Math.ceil(wordCount / 220)),
    shouldStoreBlob: false,
  };
}
