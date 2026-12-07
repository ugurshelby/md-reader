"use client";

import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { FileSpreadsheet, FileText, FileType, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { DocumentDetail } from "@/lib/types";

interface UploadModalProps {
  folders: string[];
  onUploaded: (doc: DocumentDetail) => void;
  onClose: () => void;
}

const FORMAT_BADGES = [
  { ext: ".md", label: "Markdown", icon: FileText },
  { ext: ".docx", label: "Word", icon: FileType },
  { ext: ".pdf", label: "PDF", icon: FileText },
  { ext: ".xlsx / .csv", label: "Excel", icon: FileSpreadsheet },
];

export function UploadModal({ folders, onUploaded, onClose }: UploadModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [folder, setFolder] = useState(folders[0] || "Yüklenenler");
  const [customFolder, setCustomFolder] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setSelectedFiles(Array.from(files));
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0 || uploading) return;
    setUploading(true);
    const targetFolder = customFolder.trim() || folder || "Yüklenenler";
    let lastUploaded: DocumentDetail | null = null;

    try {
      for (const file of selectedFiles) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("folder", targetFolder);

        const res = await fetch("/api/documents", {
          method: "POST",
          body: fd,
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(`${file.name}: ${data.error || "Yüklenemedi"}`);
          continue;
        }
        lastUploaded = data.document;
        toast.success(`"${data.document.title}" yüklendi`);
      }

      if (lastUploaded) {
        onUploaded(lastUploaded);
        onClose();
      }
    } catch {
      toast.error("Dosya yükleme sırasında hata oluştu.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0, 0, 0, 0.62)", backdropFilter: "blur(6px)" }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 6 }}
        transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[480px] rounded-[22px] p-6 glass-popover"
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-[18px] font-semibold tracking-[-0.015em]">
              Dosya & Rapor Yükle
            </h2>
            <p className="text-[13px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
              Uzantı otomatik algılanır ve standart okuma formatına dönüştürülür.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="tactile p-1.5 rounded-full hover-surface cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Supported formats strip */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {FORMAT_BADGES.map((b) => (
            <span
              key={b.ext}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium"
              style={{
                background: "var(--bg-surface)",
                border: "1px solid var(--border-hairline)",
                color: "var(--text-secondary)",
              }}
            >
              <b.icon className="w-3 h-3" style={{ color: "var(--accent)" }} />
              <span>{b.label}</span>
              <span style={{ color: "var(--text-tertiary)" }}>{b.ext}</span>
            </span>
          ))}
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className="rounded-2xl p-7 text-center cursor-pointer transition-colors"
          style={{
            background: dragging ? "var(--accent-soft)" : "var(--bg-surface)",
            border: `1.5px dashed ${dragging ? "var(--accent)" : "var(--border-strong)"}`,
          }}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".md,.mdx,.markdown,.txt,.docx,.pdf,.xlsx,.xls,.csv,.json"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <Upload
            className="w-7 h-7 mx-auto mb-2.5"
            style={{ color: dragging ? "var(--accent)" : "var(--text-secondary)" }}
            strokeWidth={1.6}
          />
          {selectedFiles.length === 0 ? (
            <>
              <p className="text-[14px] font-medium">
                Dosyaları buraya sürükle veya seçmek için tıkla
              </p>
              <p className="text-[12px] mt-1" style={{ color: "var(--text-tertiary)" }}>
                Dosya başına en fazla 20 MB
              </p>
            </>
          ) : (
            <div className="space-y-1.5 text-left max-h-32 overflow-y-auto">
              {selectedFiles.map((f, i) => (
                <div
                  key={f.name + i}
                  className="flex items-center justify-between text-[13px] px-3 py-1.5 rounded-xl"
                  style={{ background: "var(--bg-elevated)" }}
                >
                  <span className="truncate font-medium">{f.name}</span>
                  <span
                    className="text-[11.5px] ml-2 shrink-0"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {(f.size / 1024).toFixed(1)} KB
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Folder selector */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div>
            <label
              className="block text-[11.5px] font-medium mb-1"
              style={{ color: "var(--text-secondary)" }}
            >
              Koleksiyon / Klasör
            </label>
            <select
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-[13px] outline-none"
              style={{
                background: "var(--bg-surface)",
                border: "1px solid var(--border-hairline)",
                color: "var(--text-primary)",
              }}
            >
              {Array.from(new Set(["Yüklenenler", "Trend", "Models", ...folders])).map(
                (f) => (
                  <option key={f} value={f} style={{ background: "#17171b" }}>
                    {f}
                  </option>
                )
              )}
            </select>
          </div>
          <div>
            <label
              className="block text-[11.5px] font-medium mb-1"
              style={{ color: "var(--text-secondary)" }}
            >
              Veya yeni klasör adı
            </label>
            <input
              type="text"
              value={customFolder}
              onChange={(e) => setCustomFolder(e.target.value)}
              placeholder="Örn: Araştırmalar"
              className="w-full rounded-xl px-3 py-2 text-[13px] outline-none"
              style={{
                background: "var(--bg-surface)",
                border: "1px solid var(--border-hairline)",
                color: "var(--text-primary)",
              }}
            />
          </div>
        </div>

        {/* Footer actions */}
        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="tactile px-4 py-2 rounded-full text-[13.5px] font-medium cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={selectedFiles.length === 0 || uploading}
            onClick={() => void handleUpload()}
            className="tactile inline-flex items-center gap-2 px-5 py-2 rounded-full text-[13.5px] font-medium text-white cursor-pointer disabled:opacity-40"
            style={{ background: "var(--accent)" }}
          >
            {uploading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {uploading
                ? "İşleniyor..."
                : `Yükle${selectedFiles.length > 1 ? ` (${selectedFiles.length})` : ""}`}
            </span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
