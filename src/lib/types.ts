export type ReadingTheme = "dark" | "oled" | "sepia" | "light";
export type FontFamily = "sans" | "serif" | "mono";
export type HighlightColor = "amber" | "blue" | "green" | "rose" | "purple";
export type HighlightStyle = "highlight" | "underline";

export interface ReaderSettings {
  theme: ReadingTheme;
  fontFamily: FontFamily;
  fontSize: number;
  lineHeight: number;
  maxWidth: number;
  focusMode: boolean;
  showToc: boolean;
  showHighlightBadges: boolean;
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: "dark",
  fontFamily: "sans",
  fontSize: 17,
  lineHeight: 1.72,
  maxWidth: 760,
  focusMode: false,
  showToc: true,
  showHighlightBadges: true,
};

export interface AccountSummary {
  id: string;
  displayName: string;
  settings: ReaderSettings;
}

export interface SpreadsheetSheet {
  name: string;
  headers: string[];
  rows: string[][];
  totalRows: number;
}

export interface SpreadsheetData {
  kind: "spreadsheet";
  sheets: SpreadsheetSheet[];
}

export interface PdfData {
  kind: "pdf";
  pageCount: number;
  info?: {
    title?: string;
    author?: string;
  };
}

export type DocumentStructuredData = SpreadsheetData | PdfData | null;

export interface DocumentListItem {
  id: string;
  title: string;
  filename: string;
  fileExt: string;
  mimeType: string;
  folder: string;
  fileSize: number;
  wordCount: number;
  readingTimeMin: number;
  readingProgress: number;
  isStarred: boolean;
  highlightCount: number;
  noteCount: number;
  lastOpenedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentListItem {
  contentText: string;
  contentHtml: string | null;
  structuredData: DocumentStructuredData;
  hasBlob: boolean;
}

export interface HighlightItem {
  id: string;
  documentId: string;
  documentTitle?: string;
  quoteText: string;
  prefixText: string;
  suffixText: string;
  color: HighlightColor;
  style: HighlightStyle;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface NoteItem {
  id: string;
  documentId: string | null;
  documentTitle?: string | null;
  title: string;
  content: string;
  tags: string[];
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TocHeading {
  id: string;
  text: string;
  level: number;
}
