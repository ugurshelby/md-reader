"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Copy, Highlighter, StickyNote, Underline, Check, X } from "lucide-react";
import { HighlightColor, HighlightStyle } from "@/lib/types";

interface HighlightPopoverProps {
  x: number;
  y: number;
  quoteText: string;
  onCreate: (color: HighlightColor, style: HighlightStyle, note: string) => Promise<void>;
  onClose: () => void;
}

const SWATCHES: Array<{ id: HighlightColor; label: string; dot: string }> = [
  { id: "amber", label: "Sarı", dot: "#FFD60A" },
  { id: "blue", label: "Mavi", dot: "#0A84FF" },
  { id: "green", label: "Yeşil", dot: "#30D158" },
  { id: "rose", label: "Gül", dot: "#FF375F" },
  { id: "purple", label: "Mor", dot: "#BF5AF2" },
];

export function HighlightPopover({
  x,
  y,
  quoteText,
  onCreate,
  onClose,
}: HighlightPopoverProps) {
  const [style, setStyle] = useState<HighlightStyle>("highlight");
  const [selectedColor, setSelectedColor] = useState<HighlightColor>("amber");
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const clampedX = typeof window !== "undefined"
    ? Math.max(170, Math.min(window.innerWidth - 170, x))
    : x;
  const clampedY = Math.max(76, y);

  const handleQuickMark = async (color: HighlightColor) => {
    setSelectedColor(color);
    if (noteOpen) return;
    setSaving(true);
    try {
      await onCreate(color, style, "");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWithNote = async () => {
    setSaving(true);
    try {
      await onCreate(selectedColor, style, note.trim());
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(quoteText);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        onClose();
      }, 600);
    } catch {
      onClose();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: 4 }}
      transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
      style={{
        position: "fixed",
        left: clampedX,
        top: clampedY,
        transform: "translate(-50%, -100%)",
        transformOrigin: "bottom center",
        zIndex: 60,
      }}
      onMouseDown={(e) => e.preventDefault()}
      className="glass-popover rounded-2xl p-1.5 select-none"
    >
      <div className="flex items-center gap-1">
        {/* Highlight vs Underline mode toggle */}
        <div
          className="flex items-center p-0.5 rounded-xl"
          style={{ background: "rgba(255,255,255,0.06)" }}
        >
          <button
            type="button"
            onClick={() => setStyle("highlight")}
            title="Vurgula"
            className="tactile flex items-center gap-1 px-2 py-1 rounded-[9px] text-[12px] font-medium cursor-pointer"
            style={{
              background: style === "highlight" ? "var(--bg-elevated)" : "transparent",
              color: style === "highlight" ? "var(--text-primary)" : "var(--text-secondary)",
            }}
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span>Vurgu</span>
          </button>
          <button
            type="button"
            onClick={() => setStyle("underline")}
            title="Altını Çiz"
            className="tactile flex items-center gap-1 px-2 py-1 rounded-[9px] text-[12px] font-medium cursor-pointer"
            style={{
              background: style === "underline" ? "var(--bg-elevated)" : "transparent",
              color: style === "underline" ? "var(--text-primary)" : "var(--text-secondary)",
            }}
          >
            <Underline className="w-3.5 h-3.5" />
            <span>Çizgi</span>
          </button>
        </div>

        <div className="w-px h-5 mx-0.5" style={{ background: "var(--border-hairline)" }} />

        {/* Color Swatches */}
        <div className="flex items-center gap-1 px-1">
          {SWATCHES.map((swatch) => (
            <button
              key={swatch.id}
              type="button"
              disabled={saving}
              onClick={() => void handleQuickMark(swatch.id)}
              title={`${swatch.label} ${style === "underline" ? "altı çizili" : "vurgu"}`}
              className="tactile w-6 h-6 rounded-full flex items-center justify-center cursor-pointer"
              style={{
                boxShadow:
                  noteOpen && selectedColor === swatch.id
                    ? `0 0 0 2px var(--bg-surface), 0 0 0 3.5px ${swatch.dot}`
                    : "none",
              }}
            >
              <span
                className="w-4 h-4 rounded-full block"
                style={{
                  backgroundColor: swatch.dot,
                  border: style === "underline" ? "2px solid rgba(0,0,0,0.28)" : "none",
                }}
              />
            </button>
          ))}
        </div>

        <div className="w-px h-5 mx-0.5" style={{ background: "var(--border-hairline)" }} />

        {/* Add Note toggle */}
        <button
          type="button"
          onClick={() => setNoteOpen((v) => !v)}
          title="Not ekle"
          className="tactile p-1.5 rounded-xl cursor-pointer hover-surface"
          style={{
            color: noteOpen ? "var(--accent)" : "var(--text-secondary)",
            background: noteOpen ? "var(--accent-soft)" : "transparent",
          }}
        >
          <StickyNote className="w-4 h-4" />
        </button>

        {/* Copy */}
        <button
          type="button"
          onClick={() => void handleCopy()}
          title="Metni kopyala"
          className="tactile p-1.5 rounded-xl cursor-pointer hover-surface"
          style={{ color: copied ? "var(--success)" : "var(--text-secondary)" }}
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
        </button>
      </div>

      {noteOpen && (
        <div
          className="mt-2 pt-2 px-1 pb-1"
          style={{ borderTop: "1px solid var(--border-hairline)" }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Bu alıntı için notun..."
            rows={2}
            autoFocus
            className="w-full rounded-xl px-2.5 py-2 text-[13px] outline-none resize-none"
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border-hairline)",
              color: "var(--text-primary)",
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSaveWithNote();
              } else if (e.key === "Escape") {
                onClose();
              }
            }}
          />
          <div className="flex items-center justify-between mt-1.5">
            <span className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
              Ctrl + Enter ile kaydet
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onClose}
                className="tactile px-2 py-1 rounded-lg text-[12px] cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveWithNote()}
                className="tactile px-3 py-1 rounded-full text-[12px] font-medium text-white cursor-pointer disabled:opacity-50"
                style={{ background: "var(--accent)" }}
              >
                {saving ? "Kaydediliyor..." : "Kaydet"}
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
