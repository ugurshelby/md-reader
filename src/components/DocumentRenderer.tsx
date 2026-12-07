"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";
import { AnimatePresence } from "framer-motion";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  Save,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  DocumentDetail,
  HighlightColor,
  HighlightItem,
  HighlightStyle,
  ReaderSettings,
  TocHeading,
} from "@/lib/types";
import {
  applyHighlightsToContainer,
  applyLiveFindHighlights,
  extractSelectionContext,
} from "@/lib/highlight-dom";
import { HighlightPopover } from "./HighlightPopover";
import { SpreadsheetViewer } from "./SpreadsheetViewer";

interface DocumentRendererProps {
  document: DocumentDetail;
  highlights: HighlightItem[];
  settings: ReaderSettings;
  editingMarkdown: boolean;
  findOpen: boolean;
  jumpHighlightId: string | null;
  onClearJumpHighlight: () => void;
  onCloseFind: () => void;
  onFinishEditMarkdown: () => void;
  onSaveMarkdown: (nextContent: string) => Promise<void>;
  onCreateHighlight: (payload: {
    quoteText: string;
    prefixText: string;
    suffixText: string;
    color: HighlightColor;
    style: HighlightStyle;
    note: string;
  }) => Promise<void>;
  onSelectHighlight: (highlightId: string) => void;
  onHeadingsExtracted: (headings: TocHeading[]) => void;
  onProgressChange: (progress: number) => void;
}

interface PendingSelection {
  quoteText: string;
  prefixText: string;
  suffixText: string;
  x: number;
  y: number;
}

function CodeBlock({ children }: { children?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const preRef = useRef<HTMLPreElement>(null);

  const handleCopy = async () => {
    const text = preRef.current?.innerText || "";
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="relative group my-5">
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label="Kodu kopyala"
        className="tactile absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
        style={{
          background: "var(--bg-elevated)",
          border: "1px solid var(--border-hairline)",
          color: copied ? "var(--success)" : "var(--text-secondary)",
        }}
      >
        {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
        <span>{copied ? "Kopyalandı" : "Kopyala"}</span>
      </button>
      <pre ref={preRef}>{children}</pre>
    </div>
  );
}

export function DocumentRenderer({
  document: doc,
  highlights,
  settings,
  editingMarkdown,
  findOpen,
  jumpHighlightId,
  onClearJumpHighlight,
  onCloseFind,
  onFinishEditMarkdown,
  onSaveMarkdown,
  onCreateHighlight,
  onSelectHighlight,
  onHeadingsExtracted,
  onProgressChange,
}: DocumentRendererProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const proseRef = useRef<HTMLDivElement>(null);
  const progressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [pdfMode, setPdfMode] = useState<"smart" | "original">("smart");
  const [pendingSelection, setPendingSelection] = useState<PendingSelection | null>(null);
  const [draftMarkdown, setDraftMarkdown] = useState(doc.contentText);
  const [savingMd, setSavingMd] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [findMatches, setFindMatches] = useState(0);

  useEffect(() => {
    setDraftMarkdown(doc.contentText);
    setPendingSelection(null);
    setPdfMode("smart");
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [doc.id, doc.contentText]);

  // Extract headings for Table of Contents whenever document content renders
  useEffect(() => {
    const el = proseRef.current;
    if (!el || editingMarkdown || (doc.fileExt === "pdf" && pdfMode === "original")) {
      onHeadingsExtracted([]);
      return;
    }

    const timer = setTimeout(() => {
      const headingEls = el.querySelectorAll("h1, h2, h3, h4");
      const list: TocHeading[] = [];
      headingEls.forEach((node, idx) => {
        const text = (node.textContent || "").trim();
        if (!text) return;
        if (!node.id) {
          node.id = `heading-${idx}`;
        }
        list.push({
          id: node.id,
          text,
          level: Number(node.tagName.replace("H", "")) || 2,
        });
      });
      onHeadingsExtracted(list);
    }, 60);

    return () => clearTimeout(timer);
  }, [doc.id, doc.contentText, doc.contentHtml, doc.fileExt, editingMarkdown, pdfMode, onHeadingsExtracted]);

  // Apply persisted highlights & underlines to DOM
  useEffect(() => {
    const el = proseRef.current;
    if (!el || editingMarkdown || (doc.fileExt === "pdf" && pdfMode === "original")) return;

    const timer = setTimeout(() => {
      applyHighlightsToContainer(el, highlights, onSelectHighlight);
    }, 50);

    return () => clearTimeout(timer);
  }, [doc.id, doc.contentText, doc.contentHtml, doc.fileExt, highlights, editingMarkdown, pdfMode, onSelectHighlight]);

  // Smoothly scroll & pulse when jumping to a specific highlight
  useEffect(() => {
    if (!jumpHighlightId) return;
    const el = proseRef.current;
    if (!el) return;

    const timer = setTimeout(() => {
      const target = el.querySelector<HTMLElement>(
        `mark.reader-mark[data-highlight-id="${jumpHighlightId}"]`
      );
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.classList.add("reader-mark-pulse");
        setTimeout(() => target.classList.remove("reader-mark-pulse"), 1600);
      }
      onClearJumpHighlight();
    }, 180);

    return () => clearTimeout(timer);
  }, [jumpHighlightId, highlights, onClearJumpHighlight]);

  // Live in-document find using CSS Custom Highlight API
  useEffect(() => {
    const el = proseRef.current;
    if (!el) return;
    if (!findOpen || !findQuery.trim()) {
      applyLiveFindHighlights(el, "");
      setFindMatches(0);
      return;
    }
    const count = applyLiveFindHighlights(el, findQuery);
    setFindMatches(count);
  }, [findOpen, findQuery, doc.id]);

  // Handle text selection for floating Highlight / Underline toolbar
  const handlePointerUp = useCallback(() => {
    if (editingMarkdown) return;
    const el = proseRef.current;
    if (!el) return;

    requestAnimationFrame(() => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setPendingSelection(null);
        return;
      }
      const ctx = extractSelectionContext(el, sel);
      if (!ctx) {
        setPendingSelection(null);
        return;
      }
      setPendingSelection({
        quoteText: ctx.quoteText,
        prefixText: ctx.prefixText,
        suffixText: ctx.suffixText,
        x: ctx.rect.left + ctx.rect.width / 2,
        y: ctx.rect.top - 10,
      });
    });
  }, [editingMarkdown]);

  // Track scroll reading progress
  const handleScroll = useCallback(() => {
    if (pendingSelection) {
      setPendingSelection(null);
    }
    const container = scrollRef.current;
    if (!container) return;
    const maxScroll = container.scrollHeight - container.clientHeight;
    if (maxScroll <= 40) return;
    const pct = Math.min(100, Math.max(0, Math.round((container.scrollTop / maxScroll) * 100)));

    if (progressTimerRef.current) clearTimeout(progressTimerRef.current);
    progressTimerRef.current = setTimeout(() => {
      onProgressChange(pct);
    }, 350);
  }, [pendingSelection, onProgressChange]);

  const markdownComponents = useMemo(
    () => ({
      table: ({ children }: { children?: React.ReactNode }) => (
        <div className="reader-table-wrap">
          <table>{children}</table>
        </div>
      ),
      pre: ({ children }: { children?: React.ReactNode }) => (
        <CodeBlock>{children}</CodeBlock>
      ),
      a: ({
        href,
        children,
      }: {
        href?: string;
        children?: React.ReactNode;
      }) => {
        const isExternal = href?.startsWith("http");
        return (
          <a
            href={href}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
          >
            {children}
          </a>
        );
      },
    }),
    []
  );

  const handleSaveEdit = async () => {
    setSavingMd(true);
    try {
      await onSaveMarkdown(draftMarkdown);
      onFinishEditMarkdown();
    } finally {
      setSavingMd(false);
    }
  };

  const isSpreadsheet =
    doc.structuredData?.kind === "spreadsheet" &&
    ["xlsx", "xls", "csv"].includes(doc.fileExt);
  const isPdf = doc.fileExt === "pdf";
  const isDocx = doc.fileExt === "docx" && Boolean(doc.contentHtml);

  // Format PDF smart-reading paragraphs cleanly
  const pdfParagraphs = useMemo(() => {
    if (!isPdf) return [];
    return doc.contentText
      .split(/\n{2,}/)
      .map((p) => p.replace(/\n/g, " ").trim())
      .filter(Boolean);
  }, [isPdf, doc.contentText]);

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      onMouseUp={handlePointerUp}
      className="flex-1 overflow-y-auto relative"
      style={{ background: "var(--read-bg)" }}
    >
      {/* In-document Find Bar */}
      <AnimatePresence>
        {findOpen && (
          <div className="sticky top-3 z-30 flex justify-end px-6 pointer-events-none">
            <div
              className="pointer-events-auto glass-popover rounded-full px-3.5 py-1.5 flex items-center gap-2.5"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <Search className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
              <input
                type="text"
                autoFocus
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
                placeholder="Belge içinde bul..."
                className="bg-transparent text-[13px] outline-none w-48"
                style={{ color: "var(--text-primary)" }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setFindQuery("");
                    onCloseFind();
                  }
                }}
              />
              {findQuery.trim().length >= 2 && (
                <span className="text-[11.5px] tabular-nums" style={{ color: "var(--text-tertiary)" }}>
                  {findMatches} eşleşme
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setFindQuery("");
                  onCloseFind();
                }}
                className="tactile p-1 rounded-full hover-surface cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Wrapper */}
      <div
        className="mx-auto px-6 sm:px-10 pt-8 pb-28 transition-[max-width] duration-200"
        style={{
          maxWidth: isSpreadsheet || (isPdf && pdfMode === "original")
            ? "1160px"
            : `${settings.maxWidth + 80}px`,
        }}
      >
        {/* Document Meta Banner */}
        <div
          className="mb-7 pb-5 flex flex-wrap items-center justify-between gap-3"
          style={{ borderBottom: "1px solid var(--read-border)" }}
        >
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <span
              className="px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wide"
              style={{
                background: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              {doc.fileExt}
            </span>
            <span
              className="px-2.5 py-0.5 rounded-full"
              style={{
                background: "var(--read-surface)",
                border: "1px solid var(--read-border)",
                color: "var(--read-muted)",
              }}
            >
              {doc.folder}
            </span>
            <span style={{ color: "var(--read-muted)" }}>
              {doc.wordCount.toLocaleString("tr-TR")} kelime · ~{doc.readingTimeMin} dk okuma
            </span>
            {doc.structuredData?.kind === "pdf" && (
              <span style={{ color: "var(--read-muted)" }}>
                · {doc.structuredData.pageCount} sayfa
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* PDF Smart vs Original Mode Switch */}
            {isPdf && doc.hasBlob && (
              <div
                className="flex items-center p-0.5 rounded-full"
                style={{
                  background: "var(--read-surface)",
                  border: "1px solid var(--read-border)",
                }}
              >
                <button
                  type="button"
                  onClick={() => setPdfMode("smart")}
                  className="tactile inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium cursor-pointer"
                  style={{
                    background: pdfMode === "smart" ? "var(--accent)" : "transparent",
                    color: pdfMode === "smart" ? "#FFFFFF" : "var(--read-muted)",
                  }}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Akıllı Okuma</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPdfMode("original")}
                  className="tactile inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium cursor-pointer"
                  style={{
                    background: pdfMode === "original" ? "var(--accent)" : "transparent",
                    color: pdfMode === "original" ? "#FFFFFF" : "var(--read-muted)",
                  }}
                >
                  <FileText className="w-3 h-3" />
                  <span>Orijinal PDF</span>
                </button>
              </div>
            )}

            <a
              href={`/api/documents/${doc.id}/file?download=1`}
              title="Dosyayı indir"
              className="tactile inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium"
              style={{
                background: "var(--read-surface)",
                border: "1px solid var(--read-border)",
                color: "var(--read-muted)",
              }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>İndir</span>
            </a>
          </div>
        </div>

        {/* Inline Markdown Editor */}
        {editingMarkdown ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span
                className="inline-flex items-center gap-1.5 text-[13px] font-medium"
                style={{ color: "var(--accent)" }}
              >
                <FileCode2 className="w-4 h-4" />
                <span>Markdown Düzenleme Modu</span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraftMarkdown(doc.contentText);
                    onFinishEditMarkdown();
                  }}
                  className="tactile px-3.5 py-1.5 rounded-full text-[13px] cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  disabled={savingMd}
                  onClick={() => void handleSaveEdit()}
                  className="tactile inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[13px] font-medium text-white cursor-pointer disabled:opacity-50"
                  style={{ background: "var(--accent)" }}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingMd ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}</span>
                </button>
              </div>
            </div>
            <textarea
              value={draftMarkdown}
              onChange={(e) => setDraftMarkdown(e.target.value)}
              className="w-full min-h-[70vh] rounded-2xl p-5 text-[14.5px] leading-[1.68] outline-none resize-y"
              style={{
                fontFamily: "var(--font-mono-read)",
                background: "var(--read-surface)",
                border: "1px solid var(--read-border)",
                color: "var(--read-text)",
              }}
            />
          </div>
        ) : isSpreadsheet && doc.structuredData?.kind === "spreadsheet" ? (
          <SpreadsheetViewer
            data={doc.structuredData}
            documentId={doc.id}
            filename={doc.filename}
            hasBlob={doc.hasBlob}
          />
        ) : isPdf && pdfMode === "original" && doc.hasBlob ? (
          <div
            className="rounded-2xl overflow-hidden"
            style={{
              border: "1px solid var(--read-border)",
              background: "var(--read-surface)",
              height: "78vh",
            }}
          >
            <iframe
              src={`/api/documents/${doc.id}/file`}
              title={doc.title}
              className="w-full h-full border-0"
            />
          </div>
        ) : (
          <article
            ref={proseRef}
            className="reader-prose"
            data-font={settings.fontFamily}
            style={
              {
                "--reader-font-size": `${settings.fontSize}px`,
                "--reader-line-height": String(settings.lineHeight),
              } as React.CSSProperties
            }
          >
            {isDocx && doc.contentHtml ? (
              <>
                <h1>{doc.title}</h1>
                <div dangerouslySetInnerHTML={{ __html: doc.contentHtml }} />
              </>
            ) : isPdf ? (
              <>
                <h1>{doc.title}</h1>
                {pdfParagraphs.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </>
            ) : (
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeSlug]}
                components={markdownComponents}
              >
                {doc.contentText}
              </ReactMarkdown>
            )}
          </article>
        )}
      </div>

      {/* Floating Apple Pill Highlight / Underline Toolbar */}
      <AnimatePresence>
        {pendingSelection && (
          <HighlightPopover
            x={pendingSelection.x}
            y={pendingSelection.y}
            quoteText={pendingSelection.quoteText}
            onClose={() => {
              setPendingSelection(null);
              window.getSelection()?.removeAllRanges();
            }}
            onCreate={async (color, style, note) => {
              try {
                await onCreateHighlight({
                  quoteText: pendingSelection.quoteText,
                  prefixText: pendingSelection.prefixText,
                  suffixText: pendingSelection.suffixText,
                  color,
                  style,
                  note,
                });
                setPendingSelection(null);
                window.getSelection()?.removeAllRanges();
              } catch {
                toast.error("Vurgu kaydedilemedi.");
              }
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
