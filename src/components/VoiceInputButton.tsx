"use client";

import { useRef, useState } from "react";
import { Loader2, Mic, Square } from "lucide-react";

interface SpeechRecResultEvent {
  results: {
    [index: number]: {
      [altIndex: number]: { transcript: string };
    };
  };
}

interface SpeechRecInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecResultEvent) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecCtor = new () => SpeechRecInstance;

export interface VoiceAiResult {
  cleanText: string;
  nhomLoi?: string;
  tinhTrangLoi?: string;
  phuongAn?: "Cắt" | "Bỏ" | "";
  klLoiGram?: number | null;
  chieuCaoCat?: number | null;
}

export function VoiceInputButton({
  context,
  onResult,
  compact = false,
}: {
  context: "repair" | "error" | "maint";
  onResult: (result: VoiceAiResult) => void;
  compact?: boolean;
}) {
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const speechRef = useRef<SpeechRecInstance | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  async function sendToVoiceApi(payload: {
    text?: string;
    audioBase64?: string;
    mimeType?: string;
  }) {
    setProcessing(true);
    setErr(null);
    try {
      const res = await fetch("/api/ai/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context, ...payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.result) {
        if (payload.text) {
          onResult({ cleanText: payload.text });
        } else {
          setErr(json.error || "Không xử lý được giọng nói");
        }
        return;
      }
      onResult(json.result as VoiceAiResult);
    } catch {
      if (payload.text) {
        onResult({ cleanText: payload.text });
      } else {
        setErr("Lỗi kết nối giọng nói AI");
      }
    } finally {
      setProcessing(false);
    }
  }

  function stopActive() {
    if (speechRef.current) {
      try {
        speechRef.current.stop();
      } catch {}
      speechRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {}
    }
    setRecording(false);
  }

  async function handleStart() {
    if (recording) {
      stopActive();
      return;
    }
    setErr(null);

    const w = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;

    if (SpeechCtor) {
      try {
        const rec = new SpeechCtor();
        rec.lang = "vi-VN";
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        let handled = false;
        rec.onresult = (ev) => {
          handled = true;
          const transcript = ev.results?.[0]?.[0]?.transcript || "";
          setRecording(false);
          if (transcript.trim()) {
            void sendToVoiceApi({ text: transcript.trim() });
          }
        };
        rec.onerror = (ev) => {
          setRecording(false);
          if (!handled && ev?.error !== "aborted") {
            setErr("Không nghe rõ, hãy thử nói lại");
          }
        };
        rec.onend = () => {
          setRecording(false);
          speechRef.current = null;
        };
        speechRef.current = rec;
        setRecording(true);
        rec.start();
        return;
      } catch {
        setRecording(false);
      }
    }

    // MediaRecorder audio fallback (for browsers without Web Speech API)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setErr("Trình duyệt không hỗ trợ micro");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunksRef.current, {
          type: rec.mimeType || "audio/webm",
        });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = String(reader.result || "");
          if (dataUrl) {
            void sendToVoiceApi({
              audioBase64: dataUrl,
              mimeType: rec.mimeType || "audio/webm",
            });
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = rec;
      setRecording(true);
      rec.start();
      setTimeout(() => {
        if (rec.state !== "inactive") rec.stop();
      }, 12000);
    } catch {
      setRecording(false);
      setErr("Chưa cấp quyền Micro");
    }
  }

  return (
    <div className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={processing}
        onClick={() => void handleStart()}
        title="Nói tiếng Việt để nhập nhanh"
        className={`inline-flex items-center gap-1 rounded-xl border font-bold transition ${
          compact ? "px-2.5 py-1.5 text-[11px]" : "px-3 py-1.5 text-xs"
        } ${
          recording
            ? "animate-pulse border-red-500 bg-red-600 text-white"
            : "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"
        } disabled:opacity-50`}
      >
        {processing ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Đang lọc...</span>
          </>
        ) : recording ? (
          <>
            <Square className="h-3 w-3 fill-current" />
            <span>Dừng nói</span>
          </>
        ) : (
          <>
            <Mic className="h-3.5 w-3.5" />
            <span>{compact ? "Nói" : "Nói để nhập"}</span>
          </>
        )}
      </button>
      {err && <span className="mt-0.5 text-[10px] font-semibold text-red-600">{err}</span>}
    </div>
  );
}
