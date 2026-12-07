"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Check,
  Eye,
  FileText,
  PenLine,
  Pin,
  Plus,
  Search,
  Tag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { NoteItem } from "@/lib/types";

interface NotebookViewProps {
  notes: NoteItem[];
  onNotesChange: (next: NoteItem[]) => void;
  onOpenDocument: (documentId: string) => void;
}

export function NotebookView({
  notes,
  onNotesChange,
  onOpenDocument,
}: NotebookViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "standalone" | "linked">("all");
  const [previewMode, setPreviewMode] = useState(false);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (filter === "standalone" && n.documentId) return false;
      if (filter === "linked" && !n.documentId) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q)) ||
        (n.documentTitle?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [notes, search, filter]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === selectedId) ?? null,
    [notes, selectedId]
  );

  useEffect(() => {
    if (activeNote) {
      setTitle(activeNote.title);
      setContent(activeNote.content);
      setTagsInput(activeNote.tags.join(", "));
      setSaveState("idle");
    }
  }, [activeNote?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const persistNote = async (
    noteId: string,
    patch: { title?: string; content?: string; tags?: string[]; isPinned?: boolean }
  ) => {
    setSaveState("saving");
    try {
      const res = await fetch(`/api/notes/${noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error();
      const updated = await res.json();
      onNotesChange(
        notes.map((n) =>
          n.id === noteId
            ? {
                ...n,
                title: updated.title,
                content: updated.content,
                tags: updated.tags,
                isPinned: updated.isPinned,
                updatedAt: new Date().toISOString(),
              }
            : n
        )
      );
      setSaveState("saved");
    } catch {
      setSaveState("idle");
      toast.error("Not kaydedilemedi.");
    }
  };

  const scheduleAutosave = (
    noteId: string,
    nextTitle: string,
    nextContent: string,
    nextTagsStr: string
  ) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSaveState("saving");
    saveTimerRef.current = setTimeout(() => {
      const tags = nextTagsStr
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      void persistNote(noteId, { title: nextTitle, content: nextContent, tags });
    }, 550);
  };

  const createNote = async () => {
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Yeni Not",
          content: "",
          tags: [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onNotesChange([data.note, ...notes]);
      setSelectedId(data.note.id);
      setPreviewMode(false);
      toast.success("Yeni not oluşturuldu");
    } catch {
      toast.error("Not oluşturulamadı.");
    }
  };

  const deleteNote = async (noteId: string) => {
    try {
      const res = await fetch(`/api/notes/${noteId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      const remaining = notes.filter((n) => n.id !== noteId);
      onNotesChange(remaining);
      setSelectedId(remaining[0]?.id ?? null);
      toast.success("Not silindi");
    } catch {
      toast.error("Not silinemedi.");
    }
  };

  return (
    <div className="h-full flex overflow-hidden">
      {/* Left Notes List */}
      <div
        className="w-[300px] shrink-0 flex flex-col h-full"
        style={{
          background: "var(--bg-sidebar)",
          borderRight: "1px solid var(--border-hairline)",
        }}
      >
        <div className="p-4 space-y-3" style={{ borderBottom: "1px solid var(--border-hairline)" }}>
          <div className="flex items-center justify-between">
            <h1 className="text-[17px] font-semibold tracking-[-0.015em]">Not Defteri</h1>
            <button
              type="button"
              onClick={() => void createNote()}
              className="tactile inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12.5px] font-medium text-white cursor-pointer"
              style={{ background: "var(--accent)" }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Yeni Not</span>
            </button>
          </div>

          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl"
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border-hairline)",
            }}
          >
            <Search className="w-3.5 h-3.5" style={{ color: "var(--text-tertiary)" }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Notlarda ara..."
              className="bg-transparent text-[13px] outline-none w-full"
              style={{ color: "var(--text-primary)" }}
            />
          </div>

          <div className="flex items-center gap-1">
            {(
              [
                ["all", "Tümü"],
                ["linked", "Belge Notları"],
                ["standalone", "Bağımsız"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className="tactile px-2.5 py-1 rounded-full text-[11.5px] font-medium cursor-pointer"
                style={{
                  background: filter === key ? "var(--bg-elevated)" : "transparent",
                  color: filter === key ? "var(--text-primary)" : "var(--text-tertiary)",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.map((n) => {
            const active = n.id === selectedId;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => setSelectedId(n.id)}
                className="tactile w-full text-left p-3 rounded-xl cursor-pointer hover-surface"
                style={{
                  background: active ? "var(--bg-active)" : "transparent",
                  border: active
                    ? "1px solid rgba(10, 132, 255, 0.28)"
                    : "1px solid transparent",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-medium truncate">{n.title}</span>
                  {n.isPinned && (
                    <Pin className="w-3 h-3 shrink-0" style={{ color: "var(--accent)" }} />
                  )}
                </div>
                <p
                  className="text-[12px] line-clamp-2 mt-1"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {n.content.replace(/[#*_`>-]/g, "").trim() || "Boş not..."}
                </p>
                <div className="flex items-center gap-2 mt-2 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                  {n.documentTitle && (
                    <span className="truncate max-w-[160px] inline-flex items-center gap-1">
                      <FileText className="w-3 h-3 shrink-0" />
                      {n.documentTitle}
                    </span>
                  )}
                  <span className="ml-auto shrink-0">
                    {new Date(n.updatedAt).toLocaleDateString("tr-TR", {
                      day: "2-digit",
                      month: "short",
                    })}
                  </span>
                </div>
              </button>
            );
          })}

          {filtered.length === 0 && (
            <div className="p-8 text-center text-[13px]" style={{ color: "var(--text-tertiary)" }}>
              Not bulunamadı.
            </div>
          )}
        </div>
      </div>

      {/* Right Note Editor */}
      <div className="flex-1 flex flex-col h-full" style={{ background: "var(--read-bg)" }}>
        {activeNote ? (
          <>
            <div
              className="h-14 px-6 flex items-center justify-between gap-3 glass-bar shrink-0"
              style={{ borderBottom: "1px solid var(--border-hairline)" }}
            >
              <div className="flex items-center gap-2 min-w-0">
                {activeNote.documentId && activeNote.documentTitle && (
                  <button
                    type="button"
                    onClick={() => onOpenDocument(activeNote.documentId!)}
                    className="tactile inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium truncate max-w-[260px] cursor-pointer"
                    style={{
                      background: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{activeNote.documentTitle}</span>
                  </button>
                )}
                <span className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                  {saveState === "saving"
                    ? "Kaydediliyor..."
                    : saveState === "saved"
                    ? "Kaydedildi"
                    : ""}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewMode((v) => !v)}
                  className="tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium cursor-pointer"
                  style={{
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border-hairline)",
                    color: "var(--text-primary)",
                  }}
                >
                  {previewMode ? (
                    <>
                      <PenLine className="w-3.5 h-3.5" />
                      <span>Düzenle</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Önizle</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void persistNote(activeNote.id, { isPinned: !activeNote.isPinned })
                  }
                  title={activeNote.isPinned ? "Sabitlemeyi kaldır" : "Sabitle"}
                  className="tactile p-2 rounded-xl hover-surface cursor-pointer"
                  style={{
                    color: activeNote.isPinned ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <Pin className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => void deleteNote(activeNote.id)}
                  title="Notu sil"
                  className="tactile p-2 rounded-xl hover-surface cursor-pointer"
                  style={{ color: "var(--danger)" }}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-8 py-8">
              <div className="max-w-[760px] mx-auto space-y-4">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    scheduleAutosave(activeNote.id, e.target.value, content, tagsInput);
                  }}
                  placeholder="Not başlığı..."
                  className="w-full bg-transparent text-[28px] font-bold tracking-[-0.025em] outline-none"
                  style={{ color: "var(--read-heading)" }}
                />

                <div className="flex items-center gap-2">
                  <Tag className="w-3.5 h-3.5" style={{ color: "var(--text-tertiary)" }} />
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => {
                      setTagsInput(e.target.value);
                      scheduleAutosave(activeNote.id, title, content, e.target.value);
                    }}
                    placeholder="Etiketler (virgülle ayır: ai, özet, fikir)"
                    className="w-full bg-transparent text-[13px] outline-none"
                    style={{ color: "var(--text-secondary)" }}
                  />
                  {saveState === "saved" && (
                    <Check className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--success)" }} />
                  )}
                </div>

                <div className="h-px" style={{ background: "var(--border-hairline)" }} />

                {previewMode ? (
                  <div className="reader-prose" data-font="sans">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {content || "_Henüz içerik yok._"}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <textarea
                    value={content}
                    onChange={(e) => {
                      setContent(e.target.value);
                      scheduleAutosave(activeNote.id, title, e.target.value, tagsInput);
                    }}
                    placeholder="Markdown destekli notlarını buraya yaz..."
                    className="w-full min-h-[58vh] bg-transparent text-[16px] leading-[1.72] outline-none resize-y"
                    style={{ color: "var(--read-text)" }}
                  />
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <p className="text-[15px] font-medium mb-2">Not defterin hazır</p>
            <p className="text-[13px] mb-5" style={{ color: "var(--text-secondary)" }}>
              Yeni bir not oluştur veya sol listeden seç.
            </p>
            <button
              type="button"
              onClick={() => void createNote()}
              className="tactile inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13.5px] font-medium text-white cursor-pointer"
              style={{ background: "var(--accent)" }}
            >
              <Plus className="w-4 h-4" />
              <span>İlk Notu Oluştur</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
