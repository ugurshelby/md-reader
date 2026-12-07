"use client";

import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { BookOpen, Delete, Lock, Unlock } from "lucide-react";
import { AccountSummary } from "@/lib/types";

interface PinLockScreenProps {
  displayName: string;
  onUnlocked: (account: AccountSummary) => void;
}

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function PinLockScreen({ displayName, onUnlocked }: PinLockScreenProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [shakeCount, setShakeCount] = useState(0);

  const attemptLogin = useCallback(
    async (candidate: string) => {
      if (submitting || candidate.length < 4) return;
      setSubmitting(true);
      setError(null);
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: candidate }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "PIN hatalı");
          setShakeCount((c) => c + 1);
          setPin("");
          return;
        }
        setUnlocked(true);
        setTimeout(() => {
          onUnlocked(data.account);
        }, 220);
      } catch {
        setError("Bağlantı hatası. Tekrar deneyin.");
        setPin("");
      } finally {
        setSubmitting(false);
      }
    },
    [submitting, onUnlocked]
  );

  const pushDigit = useCallback(
    (digit: string) => {
      if (submitting || unlocked) return;
      setError(null);
      setPin((prev) => {
        if (prev.length >= 6) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          void attemptLogin(next);
        }
        return next;
      });
    },
    [attemptLogin, submitting, unlocked]
  );

  const popDigit = useCallback(() => {
    if (submitting || unlocked) return;
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  }, [submitting, unlocked]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        popDigit();
      } else if (e.key === "Enter" && pin.length >= 4) {
        e.preventDefault();
        void attemptLogin(pin);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pushDigit, popDigit, attemptLogin, pin]);

  return (
    <div
      className="fixed inset-0 flex items-center justify-center p-6 select-none"
      style={{
        background:
          "radial-gradient(circle at 50% 0%, rgba(10, 132, 255, 0.11), transparent 52%), var(--bg-canvas)",
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", duration: 0.42, bounce: 0 }}
        className="w-full max-w-[360px] rounded-[24px] p-8 glass-popover"
      >
        <div className="flex flex-col items-center text-center mb-7">
          <motion.div
            animate={unlocked ? { scale: [1, 1.08, 1] } : {}}
            transition={{ duration: 0.25 }}
            className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
            style={{
              background: unlocked
                ? "rgba(48, 209, 88, 0.18)"
                : "var(--accent-soft)",
              border: `1px solid ${
                unlocked ? "rgba(48, 209, 88, 0.35)" : "rgba(10, 132, 255, 0.28)"
              }`,
            }}
          >
            {unlocked ? (
              <Unlock className="w-6 h-6" style={{ color: "var(--success)" }} strokeWidth={1.75} />
            ) : (
              <BookOpen className="w-6 h-6" style={{ color: "var(--accent)" }} strokeWidth={1.75} />
            )}
          </motion.div>

          <h1
            className="text-[22px] font-semibold tracking-[-0.02em]"
            style={{ color: "var(--text-primary)" }}
          >
            Reader
          </h1>
          <p className="text-[14px] mt-1" style={{ color: "var(--text-secondary)" }}>
            Merhaba, {displayName} · Kişisel okuma alanın
          </p>
        </div>

        {/* PIN Dots */}
        <motion.div
          key={shakeCount}
          animate={
            shakeCount > 0 ? { x: [0, -10, 10, -7, 7, -3, 3, 0] } : { x: 0 }
          }
          transition={{ duration: 0.36 }}
          className="flex items-center justify-center gap-3.5 mb-3 h-7"
          aria-label="PIN giriş göstergesi"
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = pin.length > idx;
            return (
              <motion.span
                key={idx}
                animate={{
                  scale: filled ? 1.12 : 1,
                  backgroundColor: unlocked
                    ? "#30D158"
                    : filled
                    ? "#F5F5F7"
                    : "rgba(255, 255, 255, 0.14)",
                }}
                transition={{ type: "spring", duration: 0.22, bounce: 0.2 }}
                className="w-3 h-3 rounded-full"
              />
            );
          })}
          {pin.length > 4 &&
            Array.from({ length: pin.length - 4 }).map((_, i) => (
              <motion.span
                key={`extra-${i}`}
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1.1, opacity: 1 }}
                className="w-3 h-3 rounded-full bg-[#F5F5F7]"
              />
            ))}
        </motion.div>

        <div className="h-5 mb-5 text-center">
          <AnimatePresence mode="wait">
            {error ? (
              <motion.p
                key="err"
                initial={{ opacity: 0, y: -3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="text-[12.5px] font-medium"
                style={{ color: "var(--danger)" }}
              >
                {error}
              </motion.p>
            ) : (
              <motion.p
                key="hint"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-[12px] flex items-center justify-center gap-1.5"
                style={{ color: "var(--text-tertiary)" }}
              >
                <Lock className="w-3 h-3" />
                <span>PIN kodunu tuşla veya klavyeden yaz</span>
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        {/* Tactile Numeric Keypad */}
        <div className="grid grid-cols-3 gap-3 max-w-[248px] mx-auto">
          {DIGITS.map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={submitting || unlocked}
              onClick={() => pushDigit(digit)}
              className="tactile h-14 rounded-2xl text-[20px] font-medium flex items-center justify-center cursor-pointer disabled:opacity-50"
              style={{
                background: "var(--bg-surface)",
                border: "1px solid var(--border-hairline)",
                color: "var(--text-primary)",
              }}
            >
              {digit}
            </button>
          ))}

          <div />

          <button
            type="button"
            disabled={submitting || unlocked}
            onClick={() => pushDigit("0")}
            className="tactile h-14 rounded-2xl text-[20px] font-medium flex items-center justify-center cursor-pointer disabled:opacity-50"
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border-hairline)",
              color: "var(--text-primary)",
            }}
          >
            0
          </button>

          <button
            type="button"
            disabled={submitting || unlocked || pin.length === 0}
            onClick={popDigit}
            aria-label="Sil"
            className="tactile h-14 rounded-2xl flex items-center justify-center cursor-pointer disabled:opacity-30"
            style={{
              background: "transparent",
              color: "var(--text-secondary)",
            }}
          >
            <Delete className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>
      </motion.div>
    </div>
  );
}
