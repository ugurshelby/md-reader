"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Highlighter,
  Search,
  Trash2,
  Underline,
} from "lucide-react";
import { toast } from "sonner";
import { HighlightColor, HighlightItem, HighlightStyle } from "@/lib/types";

interface HighlightsViewProps {
  highlights: HighlightItem[];
  onHighlightsChange: (next: HighlightItem[]) => void;
  onJumpToHighlight: (documentId: string, highlightId: string) => void;
}

const COLOR_MAP: Record<HighlightColor, { label: string; dot: string }> = {
  amber: { label: "Sarı", dot: "#FFD60A" },
  blue: { label: "Mavi", dot: "#0A84FF" },
  green: { label: "Yeşil", dot: "#30D158" },
  rose: { label: "Gül", dot: "#FF375F" },
  purple: { label: "Mor", dot: "#BF5AF2" },
};

export function HighlightsView({
  highlights,
  onHighlightsChange,
  onJumpToHighlight,
}: HighlightsViewProps) {
  const [search, setSearch] = useState("");
  const [colorFilter, setColorFilter] = useState<HighlightColor | "all">("all");
  const [styleFilter, setStyleFilter] = useState<HighlightStyle | "all">("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return highlights.filter((h) => {
      if (colorFilter !== "all" && h.color !== colorFilter) return false;
      if (styleFilter !== "all" && h.style !== styleFilter) return false;
      if (!q) return true;
      return (
        h.quoteText.toLowerCase().includes(q) ||
        h.note.toLowerCase().includes(q) ||
        (h.documentTitle?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [highlights, search, colorFilter, styleFilter]);

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/highlights/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      onHighlightsChange(highlights.filter((h) => h.id !== id));
      toast.success("Vurgu kaldırıldı");
    } catch {
      toast.error("Vurgu silinemedi.");
    }
  };

  return (
    <div className="h-full overflow-y-auto px-8 py-8" style={{ background: "var(--read-bg)" }}>
      <div className="max-w-[920px] mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold tracking-[-0.025em]">
              Vurgular ve Altı Çizili Alıntılar
            </h1>
            <p className="text-[14px] mt-1" style={{ color: "var(--text-secondary)" }}>
              Tüm raporlarda işaretlediğin {highlights.length} pasaj tek bir arşivde.
            </p>
          </div>

          <div
            className="flex items-center gap-2 px-3.5 py-2 rounded-full w-64"
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border-hairline)",
            }}
          >
            <Search className="w-4 h-4" style={{ color: "var(--text-tertiary)" }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Alıntı veya not ara..."
              className="bg-transparent text-[13.5px] outline-none w-full"
              style={{ color: "var(--text-primary)" }}
            />
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            {(["all", "highlight", "underline"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStyleFilter(st)}
                className="tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium cursor-pointer"
                style={{
                  background: styleFilter === st ? "var(--accent)" : "var(--bg-surface)",
                  color: styleFilter === st ? "#FFFFFF" : "var(--text-secondary)",
                  border:
                    styleFilter === st ? "1px solid transparent" : "1px solid var(--border-hairline)",
                }}
              >
                {st === "highlight" && <Highlighter className="w-3.5 h-3.5" />}
                {st === "underline" && <Underline className="w-3.5 h-3.5" />}
                <span>
                  {st === "all" ? "Tümü" : st === "highlight" ? "Vurgu" : "Altı Çizili"}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={() => setColorFilter("all")}
              className="tactile px-2.5 py-1 rounded-full text-[12px] cursor-pointer"
              style={{
                background: colorFilter === "all" ? "var(--bg-elevated)" : "transparent",
                color: colorFilter === "all" ? "var(--text-primary)" : "var(--text-tertiary)",
              }}
            >
              Tüm Renkler
            </button>
            {(Object.keys(COLOR_MAP) as HighlightColor[]).map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setColorFilter(color)}
                title={COLOR_MAP[color].label}
                className="tactile w-6 h-6 rounded-full flex items-center justify-center cursor-pointer"
                style={{
                  boxShadow:
                    colorFilter === color
                      ? `0 0 0 2px var(--read-bg), 0 0 0 3.5px ${COLOR_MAP[color].dot}`
                      : "none",
                }}
              >
                <span
                  className="w-3.5 h-3.5 rounded-full"
                  style={{ background: COLOR_MAP[color].dot }}
                />
              </button>
            ))}
          </div>
        </div>

        {/* Highlights Grid */}
        {filtered.length === 0 ? (
          <div
            className="rounded-2xl p-12 text-center"
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border-hairline)",
            }}
          >
            <Highlighter
              className="w-8 h-8 mx-auto mb-3 opacity-40"
              style={{ color: "var(--text-secondary)" }}
            />
            <p className="text-[15px] font-medium">Henüz vurgu bulunmuyor</p>
            <p className="text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>
              Bir raporda metin seçerek hemen vurgulayabilir veya altını çizebilirsin.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((hl) => (
              <div
                key={hl.id}
                className="rounded-2xl p-5 flex flex-col justify-between gap-4"
                style={{
                  background: "var(--bg-surface)",
                  border: "1px solid var(--border-hairline)",
                  borderLeft: `3px solid ${COLOR_MAP[hl.color]?.dot ?? "#FFD60A"}`,
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span
                      className="inline-flex items-center gap-1.5 font-medium truncate"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {hl.style === "underline" ? (
                        <Underline className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Highlighter className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{hl.documentTitle || "Belge"}</span>
                    </span>
                    <span className="shrink-0" style={{ color: "var(--text-tertiary)" }}>
                      {new Date(hl.createdAt).toLocaleDateString("tr-TR", {
                        day: "2-digit",
                        month: "short",
                      })}
                    </span>
                  </div>

                  <blockquote
                    className="text-[14.5px] leading-[1.6]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    “{hl.quoteText}”
                  </blockquote>

                  {hl.note && (
                    <p
                      className="text-[13px] px-3 py-2 rounded-xl"
                      style={{
                        background: "var(--bg-elevated)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {hl.note}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/5">
                  <button
                    type="button"
                    onClick={() => onJumpToHighlight(hl.documentId, hl.id)}
                    className="tactile inline-flex items-center gap-1 text-[12.5px] font-medium cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    <span>Belgede Göster</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDelete(hl.id)}
                    title="Vurguyu sil"
                    className="tactile p-1.5 rounded-lg hover-surface cursor-pointer"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
