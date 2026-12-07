"use client";

import { useEffect, useRef, useState } from "react";
import { QrCode, X, Camera } from "lucide-react";
import type { MachineInfo } from "@/lib/factory";

interface QrScannerModalProps {
  open: boolean;
  machines?: MachineInfo[];
  onClose: () => void;
  onMachineFound: (machine: MachineInfo) => void;
}

function findLocalMachine(raw: string, machines?: MachineInfo[]): MachineInfo | undefined {
  if (!machines || machines.length === 0) return undefined;
  const trimmed = raw.trim();
  const clean = trimmed.replace(/^Máy\s+/i, "").trim().toUpperCase();
  const up = trimmed.toUpperCase();
  return machines.find(
    (m) =>
      m.qrCode === clean ||
      m.tenMay.toUpperCase() === up ||
      m.id.toUpperCase() === up
  );
}

export function QrScannerModal({
  open,
  machines,
  onClose,
  onMachineFound,
}: QrScannerModalProps) {
  const [manualCode, setManualCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [camStatus, setCamStatus] = useState<string>("Đang bật camera...");
  const handledRef = useRef(false);

  const submitCode = async (raw: string) => {
    const code = raw.trim();
    if (!code || busy) return;
    setError(null);

    // Instant 0ms local lookup when machine list is already loaded
    const localHit = findLocalMachine(code, machines);
    if (localHit) {
      fetch("/api/qr/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, machineName: localHit.tenMay }),
      }).catch(() => {});
      onMachineFound(localHit);
      onClose();
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/qr/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const json = (await res.json()) as { machine?: MachineInfo; error?: string };
      if (!res.ok || !json.machine) {
        setError(json.error || "Không tìm thấy máy");
        handledRef.current = false;
        setBusy(false);
        return;
      }
      onMachineFound(json.machine);
      onClose();
    } catch {
      setError("Lỗi kết nối khi tra cứu mã QR");
      handledRef.current = false;
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    handledRef.current = false;
    setError(null);
    setManualCode("");
    setCamStatus("Đang bật camera...");

    let scanner: { stop: () => Promise<void>; clear: () => void } | null = null;
    let cancelled = false;

    const start = async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        const instance = new Html5Qrcode("qr-reader-region");
        scanner = instance;
        await instance.start(
          { facingMode: "environment" },
          { fps: 12, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (handledRef.current) return;
            handledRef.current = true;
            instance.stop().catch(() => {});
            void submitCode(decodedText);
          },
          () => {}
        );
        if (!cancelled) setCamStatus("Đưa mã QR trên thân máy vào khung");
      } catch {
        if (!cancelled) {
          setCamStatus(
            "Không mở được camera (cần HTTPS hoặc cấp quyền camera). Có thể nhập mã máy bên dưới."
          );
        }
      }
    };

    void start();
    return () => {
      cancelled = true;
      if (scanner) {
        scanner
          .stop()
          .then(() => scanner?.clear())
          .catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 text-white">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2 font-bold">
          <QrCode className="h-5 w-5 text-sky-400" />
          <span>Quét QR Máy In 3D</span>
        </div>
        <button
          onClick={onClose}
          className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-200 active:bg-slate-700"
        >
          <X className="h-4 w-4" />
          Thoát
        </button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center p-4">
        <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 p-3">
          <div
            id="qr-reader-region"
            className="min-h-[240px] w-full overflow-hidden rounded-xl bg-black"
          />
          <div className="mt-2 flex items-center justify-center gap-1.5 text-center text-xs text-slate-300">
            <Camera className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span>{camStatus}</span>
          </div>
        </div>

        {error && (
          <div className="mt-3 w-full max-w-sm rounded-xl border border-red-500/40 bg-red-950/80 px-3 py-2 text-center text-sm text-red-200">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitCode(manualCode);
          }}
          className="mt-4 flex w-full max-w-sm gap-2"
        >
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Hoặc nhập mã nhanh (VD: A01, D12...)"
            className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white placeholder-slate-400 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !manualCode.trim()}
            className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {busy ? "Đang tìm..." : "Mở máy"}
          </button>
        </form>
      </div>
    </div>
  );
}
