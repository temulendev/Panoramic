"use client";

import { useEffect, useRef, useState } from "react";

// One-click audio briefing using the browser's Speech Synthesis API.
// Reads CLEAN text (markdown/bullets already stripped by lib/clean.toSpeech).
export function PlaySummary({ text }: { text: string }) {
  const [supported, setSupported] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function toggle() {
    if (!supported) return;
    const synth = window.speechSynthesis;

    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }

    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    // Calm, even briefing voice.
    u.rate = 0.98;
    u.pitch = 1.0;
    u.lang = "en-US";
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    utterRef.current = u;
    setSpeaking(true);
    synth.speak(u);
  }

  if (!supported) {
    return (
      <span className="text-xs text-muted">
        Audio not supported in this browser.
      </span>
    );
  }

  return (
    <button
      onClick={toggle}
      aria-pressed={speaking}
      className="inline-flex items-center gap-2 rounded-full border border-ink bg-ink px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
    >
      <span aria-hidden>{speaking ? "■" : "▶"}</span>
      {speaking ? "Stop" : "Play summary"}
    </button>
  );
}
