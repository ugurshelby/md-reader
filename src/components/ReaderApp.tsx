"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookMarked,
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  FileType,
  Folder,
  Highlighter,
  ListTree,
  Maximize2,
  Minimize2,
  NotebookPen,
  PanelLeft,
  PanelRight,
  PenLine,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  StickyNote,
  Trash2,
  Underline,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  AccountSummary,
  DocumentDetail,
  DocumentListItem,
  HighlightColor,
  HighlightItem,
  HighlightStyle,
  NoteItem,
  ReaderSettings,
  TocHeading,
} from "@/lib/types";
import { PinLockScreen } from "./PinLockScreen";
import { DocumentRenderer } from "./DocumentRenderer";
import { NotebookView } from "./NotebookView";
import { HighlightsView } from "./HighlightsView";
import { UploadModal } from "./UploadModal";
import { SettingsModal } from "./SettingsModal";
import { CommandPalette } from "./CommandPalette";

interface ReaderAppProps {
  initialAccount: AccountSummary | null;
  initialDisplayName: string;
}

type ActiveSection = "reader" | "notebook" | "highlights";
type InspectorTab = "toc" | "highlights" | "notes";

const COLOR_DOT: Record<HighlightColor, string> = {
  amber: "#FFD60A",
  blue: "#0A84FF",
  green: "#30D158",
  rose: "#FF375F",
  purple: "#BF5AF2",
};

function FormatIcon({ ext, className = "w-4 h-4" }: { ext: string; className?: string }) {
  if (["xlsx", "xls", "csv"].includes(ext)) {
    return <FileSpreadsheet className={className} style={{ color: "#30D158" }} />;
  }
  if (ext === "pdf") {
    return <FileText className={className} style={{ color: "#FF453A" }} />;
  }
  if (ext === "docx") {
    return <FileType className={className} style={{ color: "#0A84FF" }} />;
  }
  return <FileText className={className} style={{ color: "var(--text-secondary)" }} />;
}

export function ReaderApp({ initialAccount, initialDisplayName }: ReaderAppProps) {
  const [account, setAccount] = useState<AccountSummary | null>(initialAccount);
  const [displayName] = useState(initialDisplayName);

  const [section, setSection] = useState<ActiveSection>("reader");
  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [activeDoc, setActiveDoc] = useState<DocumentDetail | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);

  const [allHighlights, setAllHighlights] = useState<HighlightItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("toc");
  const [headings, setHeadings] = useState<TocHeading[]>([]);
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});

  const [uploadOpen, setUploadOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [editingMarkdown, setEditingMarkdown] = useState(false);
  const [jumpHighlightId, setJumpHighlightId] = useState<string | null>(null);
  const [editingHighlightNoteId, setEditingHighlightNoteId] = useState<string | null>(null);
  const [editingHighlightNoteText, setEditingHighlightNoteText] = useState("");
  const [quickNoteText, setQuickNoteText] = useState("");
  const [globalDragOver, setGlobalDragOver] = useState(false);

  const settingsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [docsRes, hlRes, notesRes] = await Promise.all([
        fetch("/api/documents"),
        fetch("/api/highlights"),
        fetch("/api/notes"),
      ]);
      if (docsRes.ok) {
        const d = await docsRes.json();
        const list: DocumentListItem[] = d.documents || [];
        setDocuments(list);
        if (list.length > 0) {
          // Open most recently opened, or first Trend 2026 report
          const sorted = [...list].sort((a, b) => {
            if (a.lastOpenedAt && b.lastOpenedAt) {
              return b.lastOpenedAt.localeCompare(a.lastOpenedAt);
            }
            if (a.lastOpenedAt) return -1;
            if (b.lastOpenedAt) return 1;
            return b.title.localeCompare(a.title, "tr");
          });
          const preferred =
            sorted.find((item) => item.lastOpenedAt) ||
            list.find((item) => item.filename.includes("2026")) ||
            list[0];
          if (preferred) {
            void openDocument(preferred.id);
          }
        }
      }
      if (hlRes.ok) {
        const h = await hlRes.json();
        setAllHighlights(h.highlights || []);
      }
      if (notesRes.ok) {
        const n = await notesRes.json();
        setNotes(n.notes || []);
      }
    } catch {
      toast.error("Kütüphane verileri yüklenemedi.");
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openDocument = useCallback(async (id: string) => {
    setSection("reader");
    setLoadingDoc(true);
    setEditingMarkdown(false);
    setFindOpen(false);
    try {
      const res = await fetch(`/api/documents/${id}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setActiveDoc(data.document);
    } catch {
      toast.error("Belge açılamadı.");
    } finally {
      setLoadingDoc(false);
    }
  }, []);

  useEffect(() => {
    if (account) {
      void loadWorkspaceData();
    }
  }, [account?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync reading theme attribute onto document root
  useEffect(() => {
    if (!account) return;
    document.documentElement.dataset.readingTheme = account.settings.theme;
  }, [account]);

  // Global keyboard shortcuts (Cmd/Ctrl+K search, Cmd/Ctrl+F find, F focus mode)
  useEffect(() => {
    if (!account) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((v) => !v);
      } else if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "f" &&
        section === "reader" &&
        activeDoc
      ) {
        e.preventDefault();
        setFindOpen(true);
      } else if (!inInput && !e.metaKey && !e.ctrlKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        updateSettings({ focusMode: !account.settings.focusMode });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [account, section, activeDoc]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateSettings = useCallback(
    (patch: Partial<ReaderSettings>) => {
      setAccount((prev) => {
        if (!prev) return prev;
        const nextSettings = { ...prev.settings, ...patch };
        if (settingsTimerRef.current) clearTimeout(settingsTimerRef.current);
        settingsTimerRef.current = setTimeout(() => {
          fetch("/api/account", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ settings: nextSettings }),
          }).catch(() => {});
        }, 400);
        return { ...prev, settings: nextSettings };
      });
    },
    []
  );

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setAccount(null);
    setActiveDoc(null);
    setSettingsOpen(false);
    toast.success("Oturum kilitlendi");
  };

  const handleToggleStar = async (docItem: { id: string; isStarred: boolean }) => {
    const next = !docItem.isStarred;
    setDocuments((prev) =>
      prev.map((d) => (d.id === docItem.id ? { ...d, isStarred: next } : d))
    );
    if (activeDoc?.id === docItem.id) {
      setActiveDoc((prev) => (prev ? { ...prev, isStarred: next } : prev));
    }
    await fetch(`/api/documents/${docItem.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isStarred: next }),
    });
  };

  const handleDeleteDocument = async (id: string) => {
    const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Belge silinemedi.");
      return;
    }
    const remaining = documents.filter((d) => d.id !== id);
    setDocuments(remaining);
    setAllHighlights((prev) => prev.filter((h) => h.documentId !== id));
    if (activeDoc?.id === id) {
      setActiveDoc(null);
      if (remaining[0]) void openDocument(remaining[0].id);
    }
    toast.success("Belge silindi");
  };

  const handleSaveMarkdown = async (nextContent: string) => {
    if (!activeDoc) return;
    const res = await fetch(`/api/documents/${activeDoc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contentText: nextContent }),
    });
    if (!res.ok) {
      toast.error("Belge kaydedilemedi.");
      return;
    }
    const updated = await res.json();
    setActiveDoc((prev) =>
      prev
        ? {
            ...prev,
            contentText: nextContent,
            wordCount: updated.wordCount,
            readingTimeMin: updated.readingTimeMin,
          }
        : prev
    );
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === activeDoc.id
          ? {
              ...d,
              wordCount: updated.wordCount,
              readingTimeMin: updated.readingTimeMin,
            }
          : d
      )
    );
    toast.success("Değişiklikler kaydedildi");
  };

  const handleProgressChange = useCallback(
    (progress: number) => {
      if (!activeDoc) return;
      setActiveDoc((prev) => (prev ? { ...prev, readingProgress: progress } : prev));
      setDocuments((prev) =>
        prev.map((d) => (d.id === activeDoc.id ? { ...d, readingProgress: progress } : d))
      );
      fetch(`/api/documents/${activeDoc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readingProgress: progress }),
      }).catch(() => {});
    },
    [activeDoc?.id] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const handleCreateHighlight = async (payload: {
    quoteText: string;
    prefixText: string;
    suffixText: string;
    color: HighlightColor;
    style: HighlightStyle;
    note: string;
  }) => {
    if (!activeDoc) return;
    const res = await fetch("/api/highlights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId: activeDoc.id, ...payload }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    setAllHighlights((prev) => [data.highlight, ...prev]);
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === activeDoc.id ? { ...d, highlightCount: d.highlightCount + 1 } : d
      )
    );
    toast.success(
      payload.style === "underline" ? "Altı çizildi" : "Vurgu kaydedildi"
    );
  };

  const handleUpdateHighlightNote = async (hlId: string, note: string) => {
    const res = await fetch(`/api/highlights/${hlId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note }),
    });
    if (!res.ok) {
      toast.error("Not güncellenemedi.");
      return;
    }
    setAllHighlights((prev) =>
      prev.map((h) => (h.id === hlId ? { ...h, note } : h))
    );
    setEditingHighlightNoteId(null);
    toast.success("Vurgu notu güncellendi");
  };

  const handleDeleteHighlight = async (hlId: string) => {
    const target = allHighlights.find((h) => h.id === hlId);
    const res = await fetch(`/api/highlights/${hlId}`, { method: "DELETE" });
    if (!res.ok) return;
    setAllHighlights((prev) => prev.filter((h) => h.id !== hlId));
    if (target) {
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === target.documentId
            ? { ...d, highlightCount: Math.max(0, d.highlightCount - 1) }
            : d
        )
      );
    }
    toast.success("Vurgu silindi");
  };

  const handleAddQuickDocNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc || !quickNoteText.trim()) return;
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentId: activeDoc.id,
        title: `${activeDoc.title.slice(0, 48)} — Not`,
        content: quickNoteText.trim(),
        tags: [activeDoc.folder.toLowerCase()],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error("Not kaydedilemedi.");
      return;
    }
    setNotes((prev) => [data.note, ...prev]);
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === activeDoc.id ? { ...d, noteCount: d.noteCount + 1 } : d
      )
    );
    setQuickNoteText("");
    toast.success("Belge notu eklendi");
  };

  const handleGlobalDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setGlobalDragOver(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;

    let lastDoc: DocumentDetail | null = null;
    for (const file of files) {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "Yüklenenler");
      const res = await fetch("/api/documents", { method: "POST", body: fd });
      const data = await res.json();
      if (res.ok && data.document) {
        lastDoc = data.document;
        toast.success(`"${data.document.title}" yüklendi`);
      } else {
        toast.error(`${file.name}: ${data.error || "Yüklenemedi"}`);
      }
    }
    if (lastDoc) {
      setDocuments((prev) => [lastDoc!, ...prev.filter((d) => d.id !== lastDoc!.id)]);
      setActiveDoc(lastDoc);
      setSection("reader");
    }
  };

  // Folder grouping for Library sidebar
  const groupedFolders = useMemo(() => {
    const map = new Map<string, DocumentListItem[]>();
    for (const doc of documents) {
      const list = map.get(doc.folder) ?? [];
      list.push(doc);
      map.set(doc.folder, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b, "tr"));
  }, [documents]);

  const starredDocs = useMemo(() => documents.filter((d) => d.isStarred), [documents]);

  const activeDocHighlights = useMemo(
    () => (activeDoc ? allHighlights.filter((h) => h.documentId === activeDoc.id) : []),
    [allHighlights, activeDoc]
  );

  const activeDocNotes = useMemo(
    () => (activeDoc ? notes.filter((n) => n.documentId === activeDoc.id) : []),
    [notes, activeDoc]
  );

  const folderNames = useMemo(() => groupedFolders.map(([name]) => name), [groupedFolders]);

  if (!account) {
    return (
      <PinLockScreen
        displayName={displayName}
        onUnlocked={(unlockedAccount) => setAccount(unlockedAccount)}
      />
    );
  }

  const focusMode = account.settings.focusMode;
  const showLeft = sidebarOpen && !focusMode;
  const showRight =
    section === "reader" && activeDoc && inspectorOpen && !focusMode;

  return (
    <div
      className="h-screen w-screen flex overflow-hidden relative"
      style={{ background: "var(--bg-canvas)", color: "var(--text-primary)" }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setGlobalDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setGlobalDragOver(false);
      }}
      onDrop={handleGlobalDrop}
    >
      {/* Global Drag & Drop Frosted Overlay */}
      <AnimatePresence>
        {globalDragOver && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-8"
            style={{
              background: "rgba(10, 132, 255, 0.14)",
              backdropFilter: "blur(12px)",
            }}
          >
            <div
              className="rounded-3xl px-12 py-10 text-center glass-popover"
              style={{ border: "2px dashed var(--accent)" }}
            >
              <Upload className="w-10 h-10 mx-auto mb-3" style={{ color: "var(--accent)" }} />
              <p className="text-[19px] font-semibold">Okumak için dosyayı bırak</p>
              <p className="text-[13.5px] mt-1" style={{ color: "var(--text-secondary)" }}>
                .md · .docx · .pdf · .xlsx · .xls · .csv · .txt
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LEFT SIDEBAR — Library & Navigation */}
      <AnimatePresence initial={false}>
        {showLeft && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 278, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
            className="h-full shrink-0 flex flex-col overflow-hidden"
            style={{
              background: "var(--bg-sidebar)",
              borderRight: "1px solid var(--border-hairline)",
            }}
          >
            {/* Brand Header */}
            <div className="h-14 px-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center"
                  style={{
                    background: "var(--accent-soft)",
                    border: "1px solid rgba(10, 132, 255, 0.25)",
                  }}
                >
                  <BookOpen className="w-4 h-4" style={{ color: "var(--accent)" }} />
                </div>
                <span className="text-[15.5px] font-semibold tracking-[-0.02em]">
                  Reader
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  title="Hızlı Ara (Ctrl+K)"
                  className="tactile p-1.5 rounded-lg hover-surface cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  title="Dosya Yükle"
                  className="tactile inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-medium text-white cursor-pointer"
                  style={{ background: "var(--accent)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Yükle</span>
                </button>
              </div>
            </div>

            {/* Workspace Mode Pills */}
            <div className="px-3 pb-3 space-y-1 shrink-0">
              <button
                type="button"
                onClick={() => setSection("reader")}
                className="tactile w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13.5px] font-medium cursor-pointer hover-surface"
                style={{
                  background: section === "reader" ? "var(--bg-elevated)" : "transparent",
                  color: section === "reader" ? "var(--text-primary)" : "var(--text-secondary)",
                }}
              >
                <span className="flex items-center gap-2.5">
                  <BookMarked className="w-4 h-4" style={{ color: "var(--accent)" }} />
                  <span>Kütüphane</span>
                </span>
                <span className="text-[11.5px] tabular-nums" style={{ color: "var(--text-tertiary)" }}>
                  {documents.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSection("notebook")}
                className="tactile w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13.5px] font-medium cursor-pointer hover-surface"
                style={{
                  background: section === "notebook" ? "var(--bg-elevated)" : "transparent",
                  color: section === "notebook" ? "var(--text-primary)" : "var(--text-secondary)",
                }}
              >
                <span className="flex items-center gap-2.5">
                  <NotebookPen className="w-4 h-4" style={{ color: "#30D158" }} />
                  <span>Not Defteri</span>
                </span>
                <span className="text-[11.5px] tabular-nums" style={{ color: "var(--text-tertiary)" }}>
                  {notes.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSection("highlights")}
                className="tactile w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13.5px] font-medium cursor-pointer hover-surface"
                style={{
                  background: section === "highlights" ? "var(--bg-elevated)" : "transparent",
                  color: section === "highlights" ? "var(--text-primary)" : "var(--text-secondary)",
                }}
              >
                <span className="flex items-center gap-2.5">
                  <Highlighter className="w-4 h-4" style={{ color: "#FFD60A" }} />
                  <span>Vurgular</span>
                </span>
                <span className="text-[11.5px] tabular-nums" style={{ color: "var(--text-tertiary)" }}>
                  {allHighlights.length}
                </span>
              </button>
            </div>

            <div className="mx-3 h-px" style={{ background: "var(--border-hairline)" }} />

            {/* Folder Tree & Documents */}
            <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
              {starredDocs.length > 0 && (
                <div>
                  <div
                    className="px-2 mb-1.5 text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    <Star className="w-3 h-3 fill-current" style={{ color: "#FFD60A" }} />
                    <span>Yıldızlılar</span>
                  </div>
                  <div className="space-y-0.5">
                    {starredDocs.map((d) => {
                      const active = section === "reader" && activeDoc?.id === d.id;
                      return (
                        <button
                          key={`star-${d.id}`}
                          type="button"
                          onClick={() => void openDocument(d.id)}
                          className="tactile w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-left text-[13px] cursor-pointer hover-surface"
                          style={{
                            background: active ? "var(--bg-active)" : "transparent",
                            color: active ? "var(--text-primary)" : "var(--text-secondary)",
                          }}
                        >
                          <FormatIcon ext={d.fileExt} className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{d.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {groupedFolders.map(([folderName, items]) => {
                const collapsed = Boolean(collapsedFolders[folderName]);
                return (
                  <div key={folderName}>
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedFolders((prev) => ({
                          ...prev,
                          [folderName]: !prev[folderName],
                        }))
                      }
                      className="w-full flex items-center gap-1.5 px-2 mb-1 text-[11.5px] font-semibold uppercase tracking-wider cursor-pointer"
                      style={{ color: "var(--text-tertiary)" }}
                    >
                      {collapsed ? (
                        <ChevronRight className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                      <Folder className="w-3 h-3" />
                      <span className="truncate">{folderName}</span>
                      <span className="ml-auto text-[10.5px] opacity-75">{items.length}</span>
                    </button>

                    {!collapsed && (
                      <div className="space-y-0.5">
                        {items.map((d) => {
                          const active = section === "reader" && activeDoc?.id === d.id;
                          return (
                            <div
                              key={d.id}
                              onClick={() => void openDocument(d.id)}
                              className="group tactile w-full px-2.5 py-2 rounded-xl cursor-pointer hover-surface"
                              style={{
                                background: active ? "var(--bg-active)" : "transparent",
                                border: active
                                  ? "1px solid rgba(10, 132, 255, 0.25)"
                                  : "1px solid transparent",
                              }}
                            >
                              <div className="flex items-start gap-2">
                                <FormatIcon
                                  ext={d.fileExt}
                                  className="w-3.5 h-3.5 mt-0.5 shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <div
                                    className="text-[13px] font-medium leading-snug line-clamp-2"
                                    style={{
                                      color: active
                                        ? "var(--text-primary)"
                                        : "var(--text-secondary)",
                                    }}
                                  >
                                    {d.title}
                                  </div>
                                  <div
                                    className="flex items-center gap-2 mt-1 text-[11px]"
                                    style={{ color: "var(--text-tertiary)" }}
                                  >
                                    <span>~{d.readingTimeMin} dk</span>
                                    {d.highlightCount > 0 && (
                                      <span style={{ color: "#FFD60A" }}>
                                        · {d.highlightCount} vurgu
                                      </span>
                                    )}
                                    {d.readingProgress > 0 && (
                                      <span className="ml-auto tabular-nums">
                                        %{Math.round(d.readingProgress)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleDeleteDocument(d.id);
                                  }}
                                  title="Belgeyi sil"
                                  className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover-surface cursor-pointer"
                                  style={{ color: "var(--text-tertiary)" }}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bottom Account Footer */}
            <div
              className="p-3 shrink-0 flex items-center justify-between"
              style={{ borderTop: "1px solid var(--border-hairline)" }}
            >
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="tactile flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover-surface flex-1 text-left cursor-pointer"
              >
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-semibold text-white shrink-0"
                  style={{ background: "var(--accent)" }}
                >
                  {account.displayName.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-medium truncate">
                    {account.displayName}
                  </div>
                  <div className="text-[11px]" style={{ color: "var(--text-tertiary)" }}>
                    Ayarlar & PIN
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Okuma Ayarları"
                className="tactile p-2 rounded-xl hover-surface cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* CENTER WORKSPACE */}
      <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Translucent Glass Header (for Reader view) */}
        {section === "reader" && (
          <header
            className="h-14 px-4 flex items-center justify-between gap-3 glass-bar shrink-0 relative z-20"
            style={{ borderBottom: "1px solid var(--border-hairline)" }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (focusMode) {
                    updateSettings({ focusMode: false });
                    setSidebarOpen(true);
                  } else {
                    setSidebarOpen((v) => !v);
                  }
                }}
                title="Kütüphane Kenar Çubuğu"
                className="tactile p-2 rounded-xl hover-surface cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                <PanelLeft className="w-4 h-4" />
              </button>

              {activeDoc && (
                <div className="min-w-0">
                  <h2 className="text-[14px] font-semibold tracking-[-0.01em] truncate">
                    {activeDoc.title}
                  </h2>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {activeDoc && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleToggleStar(activeDoc)}
                    title={activeDoc.isStarred ? "Yıldızı kaldır" : "Yıldızla"}
                    className="tactile p-2 rounded-xl hover-surface cursor-pointer"
                    style={{
                      color: activeDoc.isStarred ? "#FFD60A" : "var(--text-secondary)",
                    }}
                  >
                    <Star
                      className={`w-4 h-4 ${activeDoc.isStarred ? "fill-current" : ""}`}
                    />
                  </button>

                  {["md", "txt"].includes(activeDoc.fileExt) && (
                    <button
                      type="button"
                      onClick={() => setEditingMarkdown((v) => !v)}
                      title="Markdown Düzenle"
                      className="tactile p-2 rounded-xl hover-surface cursor-pointer"
                      style={{
                        color: editingMarkdown ? "var(--accent)" : "var(--text-secondary)",
                        background: editingMarkdown ? "var(--accent-soft)" : "transparent",
                      }}
                    >
                      <PenLine className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setFindOpen((v) => !v)}
                    title="Belge İçinde Bul (Ctrl+F)"
                    className="tactile p-2 rounded-xl hover-surface cursor-pointer"
                    style={{
                      color: findOpen ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    <Search className="w-4 h-4" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Yazı Tipi ve Görünüm (Aa)"
                className="tactile px-2.5 py-1.5 rounded-xl hover-surface text-[13px] font-semibold cursor-pointer"
                style={{ color: "var(--text-primary)" }}
              >
                Aa
              </button>

              <button
                type="button"
                onClick={() => updateSettings({ focusMode: !focusMode })}
                title="Odak Modu (F)"
                className="tactile p-2 rounded-xl hover-surface cursor-pointer"
                style={{
                  color: focusMode ? "var(--accent)" : "var(--text-secondary)",
                  background: focusMode ? "var(--accent-soft)" : "transparent",
                }}
              >
                {focusMode ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>

              {activeDoc && !focusMode && (
                <button
                  type="button"
                  onClick={() => setInspectorOpen((v) => !v)}
                  title="İçindekiler & Vurgular Paneli"
                  className="tactile p-2 rounded-xl hover-surface cursor-pointer"
                  style={{
                    color: inspectorOpen ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <PanelRight className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Hairline Reading Progress Bar */}
            {activeDoc && (
              <div
                className="absolute bottom-0 left-0 right-0 h-[2px]"
                style={{ background: "transparent" }}
              >
                <div
                  className="h-full transition-[width] duration-200"
                  style={{
                    width: `${activeDoc.readingProgress}%`,
                    background: "var(--accent)",
                  }}
                />
              </div>
            )}
          </header>
        )}

        {/* Active View Body */}
        {section === "notebook" ? (
          <NotebookView
            notes={notes}
            onNotesChange={setNotes}
            onOpenDocument={(docId) => void openDocument(docId)}
          />
        ) : section === "highlights" ? (
          <HighlightsView
            highlights={allHighlights}
            onHighlightsChange={setAllHighlights}
            onJumpToHighlight={(docId, hlId) => {
              setJumpHighlightId(hlId);
              void openDocument(docId);
            }}
          />
        ) : loadingDoc ? (
          <div
            className="flex-1 flex items-center justify-center"
            style={{ background: "var(--read-bg)" }}
          >
            <div className="space-y-3 w-full max-w-[660px] px-8 animate-pulse">
              <div className="h-8 rounded-lg w-3/4 bg-white/10" />
              <div className="h-4 rounded w-1/2 bg-white/5" />
              <div className="h-4 rounded w-full bg-white/5 mt-8" />
              <div className="h-4 rounded w-11/12 bg-white/5" />
              <div className="h-4 rounded w-4/5 bg-white/5" />
            </div>
          </div>
        ) : activeDoc ? (
          <DocumentRenderer
            document={activeDoc}
            highlights={activeDocHighlights}
            settings={account.settings}
            editingMarkdown={editingMarkdown}
            findOpen={findOpen}
            jumpHighlightId={jumpHighlightId}
            onClearJumpHighlight={() => setJumpHighlightId(null)}
            onCloseFind={() => setFindOpen(false)}
            onFinishEditMarkdown={() => setEditingMarkdown(false)}
            onSaveMarkdown={handleSaveMarkdown}
            onCreateHighlight={handleCreateHighlight}
            onSelectHighlight={(hlId) => {
              setInspectorOpen(true);
              setInspectorTab("highlights");
              const hl = allHighlights.find((item) => item.id === hlId);
              if (hl) {
                setEditingHighlightNoteId(hl.id);
                setEditingHighlightNoteText(hl.note);
              }
            }}
            onHeadingsExtracted={setHeadings}
            onProgressChange={handleProgressChange}
          />
        ) : (
          <div
            className="flex-1 flex flex-col items-center justify-center p-8 text-center"
            style={{ background: "var(--read-bg)" }}
          >
            <BookOpen className="w-10 h-10 mb-3 opacity-35" />
            <h2 className="text-[19px] font-semibold">Okumaya hazır</h2>
            <p className="text-[13.5px] mt-1 mb-5 max-w-sm" style={{ color: "var(--text-secondary)" }}>
              Sol kütüphaneden bir rapor seç ya da yeni bir Markdown, Word, PDF veya Excel dosyası sürükle-bırak.
            </p>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="tactile inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13.5px] font-medium text-white cursor-pointer"
              style={{ background: "var(--accent)" }}
            >
              <Upload className="w-4 h-4" />
              <span>Dosya Yükle</span>
            </button>
          </div>
        )}
      </main>

      {/* RIGHT INSPECTOR — TOC, Document Highlights, Document Notes */}
      <AnimatePresence initial={false}>
        {showRight && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 312, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
            className="h-full shrink-0 flex flex-col overflow-hidden"
            style={{
              background: "var(--bg-sidebar)",
              borderLeft: "1px solid var(--border-hairline)",
            }}
          >
            {/* Inspector Tabs */}
            <div
              className="h-14 px-3 flex items-center shrink-0"
              style={{ borderBottom: "1px solid var(--border-hairline)" }}
            >
              <div
                className="grid grid-cols-3 w-full p-1 rounded-xl"
                style={{ background: "var(--bg-surface)" }}
              >
                <button
                  type="button"
                  onClick={() => setInspectorTab("toc")}
                  className="tactile py-1 rounded-[9px] text-[12px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                  style={{
                    background: inspectorTab === "toc" ? "var(--bg-elevated)" : "transparent",
                    color: inspectorTab === "toc" ? "var(--text-primary)" : "var(--text-secondary)",
                  }}
                >
                  <ListTree className="w-3.5 h-3.5" />
                  <span>Başlıklar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab("highlights")}
                  className="tactile py-1 rounded-[9px] text-[12px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                  style={{
                    background:
                      inspectorTab === "highlights" ? "var(--bg-elevated)" : "transparent",
                    color:
                      inspectorTab === "highlights"
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                  }}
                >
                  <Highlighter className="w-3.5 h-3.5" />
                  <span>Vurgu ({activeDocHighlights.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab("notes")}
                  className="tactile py-1 rounded-[9px] text-[12px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                  style={{
                    background: inspectorTab === "notes" ? "var(--bg-elevated)" : "transparent",
                    color:
                      inspectorTab === "notes" ? "var(--text-primary)" : "var(--text-secondary)",
                  }}
                >
                  <StickyNote className="w-3.5 h-3.5" />
                  <span>Not ({activeDocNotes.length})</span>
                </button>
              </div>
            </div>

            {/* Inspector Body */}
            <div className="flex-1 overflow-y-auto p-3">
              {inspectorTab === "toc" && (
                <div className="space-y-0.5">
                  {headings.length === 0 ? (
                    <p
                      className="text-[12.5px] p-4 text-center"
                      style={{ color: "var(--text-tertiary)" }}
                    >
                      Bu belgede içindekiler başlığı bulunamadı.
                    </p>
                  ) : (
                    headings.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => {
                          const target = document.getElementById(h.id);
                          target?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}
                        className="tactile w-full text-left py-1.5 pr-2 rounded-lg text-[12.5px] leading-snug hover-surface cursor-pointer block truncate"
                        style={{
                          paddingLeft: `${(h.level - 1) * 12 + 8}px`,
                          color:
                            h.level <= 2 ? "var(--text-primary)" : "var(--text-secondary)",
                          fontWeight: h.level <= 2 ? 500 : 400,
                        }}
                        title={h.text}
                      >
                        {h.text}
                      </button>
                    ))
                  )}
                </div>
              )}

              {inspectorTab === "highlights" && (
                <div className="space-y-2.5">
                  {activeDocHighlights.length === 0 ? (
                    <div className="p-5 text-center space-y-1.5">
                      <Highlighter
                        className="w-6 h-6 mx-auto opacity-35"
                        style={{ color: "var(--text-secondary)" }}
                      />
                      <p className="text-[13px] font-medium">Henüz vurgu yok</p>
                      <p className="text-[12px]" style={{ color: "var(--text-tertiary)" }}>
                        Okurken herhangi bir metni seçerek vurgulayabilir veya altını çizebilirsin.
                      </p>
                    </div>
                  ) : (
                    activeDocHighlights.map((hl) => (
                      <div
                        key={hl.id}
                        className="rounded-xl p-3 space-y-2"
                        style={{
                          background: "var(--bg-surface)",
                          border: "1px solid var(--border-hairline)",
                          borderLeft: `3px solid ${COLOR_DOT[hl.color]}`,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setJumpHighlightId(hl.id)}
                          className="text-left text-[13px] leading-relaxed block w-full cursor-pointer"
                          style={{ color: "var(--text-primary)" }}
                        >
                          “{hl.quoteText}”
                        </button>

                        {editingHighlightNoteId === hl.id ? (
                          <div className="space-y-1.5">
                            <textarea
                              value={editingHighlightNoteText}
                              onChange={(e) => setEditingHighlightNoteText(e.target.value)}
                              rows={2}
                              autoFocus
                              placeholder="Notunu yaz..."
                              className="w-full rounded-lg p-2 text-[12px] outline-none resize-none"
                              style={{
                                background: "var(--bg-elevated)",
                                border: "1px solid var(--border-hairline)",
                                color: "var(--text-primary)",
                              }}
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingHighlightNoteId(null)}
                                className="px-2 py-1 text-[11.5px] cursor-pointer"
                                style={{ color: "var(--text-tertiary)" }}
                              >
                                İptal
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleUpdateHighlightNote(
                                    hl.id,
                                    editingHighlightNoteText.trim()
                                  )
                                }
                                className="px-2.5 py-1 rounded-full text-[11.5px] font-medium text-white cursor-pointer"
                                style={{ background: "var(--accent)" }}
                              >
                                Kaydet
                              </button>
                            </div>
                          </div>
                        ) : hl.note ? (
                          <p
                            onClick={() => {
                              setEditingHighlightNoteId(hl.id);
                              setEditingHighlightNoteText(hl.note);
                            }}
                            className="text-[12px] px-2.5 py-1.5 rounded-lg cursor-pointer"
                            style={{
                              background: "var(--bg-elevated)",
                              color: "var(--text-secondary)",
                            }}
                          >
                            {hl.note}
                          </p>
                        ) : null}

                        <div className="flex items-center justify-between pt-1">
                          <span
                            className="inline-flex items-center gap-1 text-[11px]"
                            style={{ color: "var(--text-tertiary)" }}
                          >
                            {hl.style === "underline" ? (
                              <Underline className="w-3 h-3" />
                            ) : (
                              <Highlighter className="w-3 h-3" />
                            )}
                            <span>{hl.style === "underline" ? "Altı çizili" : "Vurgu"}</span>
                          </span>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingHighlightNoteId(hl.id);
                                setEditingHighlightNoteText(hl.note);
                              }}
                              className="tactile px-2 py-0.5 rounded-md text-[11px] hover-surface cursor-pointer"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {hl.note ? "Notu düzenle" : "Not ekle"}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteHighlight(hl.id)}
                              className="tactile p-1 rounded-md hover-surface cursor-pointer"
                              style={{ color: "var(--text-tertiary)" }}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {inspectorTab === "notes" && (
                <div className="space-y-3">
                  <form onSubmit={handleAddQuickDocNote} className="space-y-2">
                    <textarea
                      value={quickNoteText}
                      onChange={(e) => setQuickNoteText(e.target.value)}
                      placeholder="Bu rapor hakkında hızlı not al..."
                      rows={3}
                      className="w-full rounded-xl p-3 text-[13px] outline-none resize-none"
                      style={{
                        background: "var(--bg-surface)",
                        border: "1px solid var(--border-hairline)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <button
                      type="submit"
                      disabled={!quickNoteText.trim()}
                      className="tactile w-full py-2 rounded-full text-[12.5px] font-medium text-white cursor-pointer disabled:opacity-40"
                      style={{ background: "var(--accent)" }}
                    >
                      Belge Notu Ekle
                    </button>
                  </form>

                  <div className="space-y-2">
                    {activeDocNotes.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => setSection("notebook")}
                        className="tactile rounded-xl p-3 cursor-pointer hover-surface"
                        style={{
                          background: "var(--bg-surface)",
                          border: "1px solid var(--border-hairline)",
                        }}
                      >
                        <div className="text-[13px] font-medium truncate">{n.title}</div>
                        <p
                          className="text-[12px] line-clamp-3 mt-1"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {n.content}
                        </p>
                      </div>
                    ))}
                    {activeDocNotes.length === 0 && (
                      <p
                        className="text-[12px] text-center py-4"
                        style={{ color: "var(--text-tertiary)" }}
                      >
                        Bu belgeye bağlı not henüz yok.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Modals & Command Palette */}
      <AnimatePresence>
        {uploadOpen && (
          <UploadModal
            folders={folderNames}
            onUploaded={(doc) => {
              setDocuments((prev) => [doc, ...prev.filter((d) => d.id !== doc.id)]);
              setActiveDoc(doc);
              setSection("reader");
            }}
            onClose={() => setUploadOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {settingsOpen && (
          <SettingsModal
            account={account}
            onUpdateSettings={updateSettings}
            onAccountUpdated={(updated) => setAccount(updated)}
            onLogout={() => void handleLogout()}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </AnimatePresence>

      {commandOpen && (
        <CommandPalette
          documents={documents}
          notes={notes}
          highlights={allHighlights}
          onSelectDocument={(id) => void openDocument(id)}
          onSelectNote={() => setSection("notebook")}
          onJumpToHighlight={(docId, hlId) => {
            setJumpHighlightId(hlId);
            void openDocument(docId);
          }}
          onClose={() => setCommandOpen(false)}
        />
      )}
    </div>
  );
}
