"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  KeyRound,
  LogOut,
  Minus,
  Plus,
  SlidersHorizontal,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  AccountSummary,
  FontFamily,
  ReaderSettings,
  ReadingTheme,
} from "@/lib/types";

interface SettingsModalProps {
  account: AccountSummary;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  onAccountUpdated: (account: AccountSummary) => void;
  onLogout: () => void;
  onClose: () => void;
}

const THEMES: Array<{
  id: ReadingTheme;
  label: string;
  bg: string;
  fg: string;
  border: string;
}> = [
  { id: "dark", label: "Obsidyen", bg: "#0B0B0D", fg: "#F5F5F7", border: "rgba(255,255,255,0.16)" },
  { id: "oled", label: "OLED", bg: "#000000", fg: "#EAEAEF", border: "rgba(255,255,255,0.2)" },
  { id: "sepia", label: "Sıcak", bg: "#191612", fg: "#EBE1D1", border: "rgba(235,225,209,0.22)" },
  { id: "light", label: "Açık", bg: "#F5F5F7", fg: "#1D1D1F", border: "rgba(0,0,0,0.15)" },
];

const FONTS: Array<{ id: FontFamily; label: string; sample: string; family: string }> = [
  { id: "sans", label: "SF Sans", sample: "Aa", family: "var(--font-ui)" },
  { id: "serif", label: "Editorial", sample: "Aa", family: "var(--font-serif-read)" },
  { id: "mono", label: "Mono", sample: "Aa", family: "var(--font-mono-read)" },
];

export function SettingsModal({
  account,
  onUpdateSettings,
  onAccountUpdated,
  onLogout,
  onClose,
}: SettingsModalProps) {
  const { settings } = account;
  const [tab, setTab] = useState<"reading" | "account">("reading");
  const [displayName, setDisplayName] = useState(account.displayName);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [savingAccount, setSavingAccount] = useState(false);

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    try {
      const payload: Record<string, unknown> = { displayName };
      if (newPin.trim().length > 0) {
        payload.currentPin = currentPin.trim();
        payload.newPin = newPin.trim();
      }
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Güncellenemedi");
        return;
      }
      onAccountUpdated(data.account);
      setCurrentPin("");
      setNewPin("");
      toast.success(
        payload.newPin ? "Profil ve PIN kodu güncellendi" : "Profil güncellendi"
      );
    } catch {
      toast.error("Hesap güncellenirken hata oluştu.");
    } finally {
      setSavingAccount(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0, 0, 0, 0.58)", backdropFilter: "blur(6px)" }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 6 }}
        transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-[22px] p-6 glass-popover"
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4" style={{ color: "var(--accent)" }} />
            <h2 className="text-[17px] font-semibold tracking-[-0.015em]">
              Okuma & Hesap Ayarları
            </h2>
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

        {/* Apple Segmented Control */}
        <div
          className="grid grid-cols-2 p-1 rounded-xl mb-5"
          style={{ background: "var(--bg-surface)", border: "1px solid var(--border-hairline)" }}
        >
          <button
            type="button"
            onClick={() => setTab("reading")}
            className="tactile py-1.5 rounded-[9px] text-[13px] font-medium cursor-pointer"
            style={{
              background: tab === "reading" ? "var(--bg-elevated)" : "transparent",
              color: tab === "reading" ? "var(--text-primary)" : "var(--text-secondary)",
            }}
          >
            Okuma & Editör
          </button>
          <button
            type="button"
            onClick={() => setTab("account")}
            className="tactile py-1.5 rounded-[9px] text-[13px] font-medium cursor-pointer"
            style={{
              background: tab === "account" ? "var(--bg-elevated)" : "transparent",
              color: tab === "account" ? "var(--text-primary)" : "var(--text-secondary)",
            }}
          >
            Hesap & PIN
          </button>
        </div>

        {tab === "reading" ? (
          <div className="space-y-5">
            {/* Theme Picker */}
            <div>
              <span
                className="block text-[12px] font-medium mb-2"
                style={{ color: "var(--text-secondary)" }}
              >
                Okuma Teması
              </span>
              <div className="grid grid-cols-4 gap-2">
                {THEMES.map((t) => {
                  const active = settings.theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onUpdateSettings({ theme: t.id })}
                      className="tactile rounded-xl p-2.5 flex flex-col items-center gap-1.5 cursor-pointer"
                      style={{
                        background: t.bg,
                        color: t.fg,
                        border: active
                          ? "2px solid var(--accent)"
                          : `1px solid ${t.border}`,
                      }}
                    >
                      <span className="text-[13px] font-semibold">Aa</span>
                      <span className="text-[11px] opacity-80">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Font Family */}
            <div>
              <span
                className="block text-[12px] font-medium mb-2"
                style={{ color: "var(--text-secondary)" }}
              >
                Yazı Tipi
              </span>
              <div className="grid grid-cols-3 gap-2">
                {FONTS.map((f) => {
                  const active = settings.fontFamily === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onUpdateSettings({ fontFamily: f.id })}
                      className="tactile rounded-xl py-2.5 px-3 flex flex-col items-center gap-1 cursor-pointer"
                      style={{
                        background: active ? "var(--accent-soft)" : "var(--bg-surface)",
                        border: active
                          ? "1px solid var(--accent)"
                          : "1px solid var(--border-hairline)",
                        color: active ? "var(--text-primary)" : "var(--text-secondary)",
                      }}
                    >
                      <span
                        className="text-[18px] font-medium"
                        style={{ fontFamily: f.family }}
                      >
                        {f.sample}
                      </span>
                      <span className="text-[11.5px]">{f.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Font Size */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                  Metin Boyutu
                </span>
                <span className="text-[12px] tabular-nums" style={{ color: "var(--text-primary)" }}>
                  {settings.fontSize}px
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ fontSize: Math.max(13, settings.fontSize - 1) })
                  }
                  className="tactile p-1.5 rounded-lg cursor-pointer"
                  style={{
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border-hairline)",
                  }}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="range"
                  min={13}
                  max={24}
                  step={1}
                  value={settings.fontSize}
                  onChange={(e) =>
                    onUpdateSettings({ fontSize: Number(e.target.value) })
                  }
                  className="reader-slider"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ fontSize: Math.min(24, settings.fontSize + 1) })
                  }
                  className="tactile p-1.5 rounded-lg cursor-pointer"
                  style={{
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border-hairline)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Line Height & Width */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                    Satır Aralığı
                  </span>
                  <span className="text-[11.5px] tabular-nums" style={{ color: "var(--text-tertiary)" }}>
                    {settings.lineHeight.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={1.45}
                  max={2.05}
                  step={0.05}
                  value={settings.lineHeight}
                  onChange={(e) =>
                    onUpdateSettings({ lineHeight: Number(e.target.value) })
                  }
                  className="reader-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                    Sayfa Genişliği
                  </span>
                  <span className="text-[11.5px] tabular-nums" style={{ color: "var(--text-tertiary)" }}>
                    {settings.maxWidth}px
                  </span>
                </div>
                <input
                  type="range"
                  min={600}
                  max={980}
                  step={20}
                  value={settings.maxWidth}
                  onChange={(e) =>
                    onUpdateSettings({ maxWidth: Number(e.target.value) })
                  }
                  className="reader-slider"
                />
              </div>
            </div>

            {/* Toggles */}
            <div
              className="rounded-xl p-3 space-y-2.5"
              style={{
                background: "var(--bg-surface)",
                border: "1px solid var(--border-hairline)",
              }}
            >
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[13px]">Odak Modu (Kenar çubuklarını gizle)</span>
                <input
                  type="checkbox"
                  checked={settings.focusMode}
                  onChange={(e) => onUpdateSettings({ focusMode: e.target.checked })}
                  className="w-4 h-4 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[13px]">İçindekiler panelini göster</span>
                <input
                  type="checkbox"
                  checked={settings.showToc}
                  onChange={(e) => onUpdateSettings({ showToc: e.target.checked })}
                  className="w-4 h-4 cursor-pointer"
                />
              </label>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveAccount} className="space-y-4">
            <div>
              <label
                className="flex items-center gap-1.5 text-[12px] font-medium mb-1.5"
                style={{ color: "var(--text-secondary)" }}
              >
                <User className="w-3.5 h-3.5" />
                <span>Görünür Ad</span>
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl px-3.5 py-2 text-[14px] outline-none"
                style={{
                  background: "var(--bg-surface)",
                  border: "1px solid var(--border-hairline)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div
              className="rounded-2xl p-4 space-y-3"
              style={{
                background: "var(--bg-surface)",
                border: "1px solid var(--border-hairline)",
              }}
            >
              <div className="flex items-center gap-1.5 text-[12.5px] font-medium">
                <KeyRound className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                <span>PIN Kodunu Değiştir (İsteğe bağlı)</span>
              </div>
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ""))}
                placeholder="Mevcut PIN"
                className="w-full rounded-xl px-3 py-2 text-[13.5px] outline-none"
                style={{
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-hairline)",
                  color: "var(--text-primary)",
                }}
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                placeholder="Yeni PIN (4–8 rakam)"
                className="w-full rounded-xl px-3 py-2 text-[13.5px] outline-none"
                style={{
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-hairline)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={onLogout}
                className="tactile inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-medium cursor-pointer"
                style={{
                  background: "rgba(255, 69, 58, 0.12)",
                  color: "var(--danger)",
                }}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Kilitle</span>
              </button>

              <button
                type="submit"
                disabled={savingAccount}
                className="tactile inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-[13.5px] font-medium text-white cursor-pointer disabled:opacity-50"
                style={{ background: "var(--accent)" }}
              >
                <Check className="w-4 h-4" />
                <span>{savingAccount ? "Kaydediliyor..." : "Kaydet"}</span>
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
