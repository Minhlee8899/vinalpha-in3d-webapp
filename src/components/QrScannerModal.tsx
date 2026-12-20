"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  Camera,
  Flashlight,
  ImagePlus,
  QrCode,
  RefreshCw,
  SwitchCamera,
  X,
} from "lucide-react";
import { matchMachineByQrCode } from "@/lib/constants";
import type { MachineInfo } from "@/lib/factory";

interface QrScannerModalProps {
  open: boolean;
  machines?: MachineInfo[];
  onClose: () => void;
  onMachineFound: (machine: MachineInfo) => void;
}

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
};
type BarcodeDetectorCtor = new (opts?: {
  formats?: string[];
}) => BarcodeDetectorLike;

function getBarcodeDetector(): BarcodeDetectorLike | null {
  if (typeof window === "undefined") return null;
  const Ctor = (window as Window & { BarcodeDetector?: BarcodeDetectorCtor })
    .BarcodeDetector;
  if (!Ctor) return null;
  try {
    return new Ctor({ formats: ["qr_code"] });
  } catch {
    return null;
  }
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
  const [camActive, setCamActive] = useState(false);
  const [camStatus, setCamStatus] = useState<string>("Đang bật camera...");
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string>("");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);
  const scanTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const decodingRef = useRef(false);
  const handledRef = useRef(false);
  const runSeqRef = useRef(0);

  const stopStream = useCallback(() => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    decodingRef.current = false;
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {}
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCamActive(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const submitCode = useCallback(
    async (raw: string) => {
      const code = raw.trim();
      if (!code || busy) return;
      setError(null);

      const localHit = matchMachineByQrCode(code, machines || []);
      if (localHit) {
        fetch("/api/qr/log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, machineName: localHit.tenMay }),
        }).catch(() => {});
        stopStream();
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
        const json = (await res.json()) as {
          machine?: MachineInfo;
          error?: string;
        };
        if (!res.ok || !json.machine) {
          setError(json.error || `Không tìm thấy máy khớp mã "${code}"`);
          handledRef.current = false;
          setBusy(false);
          return;
        }
        stopStream();
        onMachineFound(json.machine);
        onClose();
      } catch {
        setError("Lỗi kết nối khi tra cứu mã QR");
        handledRef.current = false;
      } finally {
        setBusy(false);
      }
    },
    [busy, machines, onClose, onMachineFound, stopStream]
  );

  const startCamera = useCallback(
    async (preferredDeviceId?: string) => {
      const seq = ++runSeqRef.current;
      stopStream();
      handledRef.current = false;
      setError(null);

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCamStatus(
          "Trình duyệt chưa hỗ trợ bật camera trực tiếp — hãy dùng nút \"Chọn ảnh QR từ thư viện\" hoặc nhập mã máy bên dưới."
        );
        return;
      }

      setCamStatus("Đang bật camera...");
      let stream: MediaStream | null = null;

      try {
        const primaryConstraints: MediaStreamConstraints = preferredDeviceId
          ? {
              video: {
                deviceId: { exact: preferredDeviceId },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              audio: false,
            }
          : {
              video: {
                facingMode: { ideal: "environment" },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              audio: false,
            };

        try {
          stream = await navigator.mediaDevices.getUserMedia(primaryConstraints);
        } catch (err) {
          const name = err instanceof DOMException ? err.name : "";
          if (name === "NotAllowedError" || name === "SecurityError") {
            throw err;
          }
          // Fallback to default camera with no constraints
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        if (seq !== runSeqRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          stopStream();
          return;
        }

        video.srcObject = stream;
        video.setAttribute("playsinline", "true");
        video.muted = true;
        await video.play().catch(() => {});

        if (seq !== runSeqRef.current) {
          stopStream();
          return;
        }

        const videoTrack = stream.getVideoTracks()[0];
        const trackDeviceId = videoTrack?.getSettings?.().deviceId || preferredDeviceId || "";
        if (trackDeviceId) setActiveDeviceId(trackDeviceId);

        try {
          const caps = videoTrack?.getCapabilities?.() as
            | (MediaTrackCapabilities & { torch?: boolean })
            | undefined;
          setTorchSupported(Boolean(caps?.torch));
        } catch {
          setTorchSupported(false);
        }

        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          if (seq === runSeqRef.current) {
            setCameras(devices.filter((d) => d.kind === "videoinput"));
          }
        } catch {}

        if (!detectorRef.current) {
          detectorRef.current = getBarcodeDetector();
        }
        if (!canvasRef.current) {
          canvasRef.current = document.createElement("canvas");
        }

        setCamActive(true);
        setCamStatus("Đưa mã QR trên tem máy vào giữa khung");

        scanTimerRef.current = setInterval(async () => {
          if (
            handledRef.current ||
            decodingRef.current ||
            seq !== runSeqRef.current
          ) {
            return;
          }
          const v = videoRef.current;
          if (!v || v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) {
            return;
          }
          decodingRef.current = true;
          try {
            let decoded = "";

            // Engine 1: Native BarcodeDetector (Chrome Android / Desktop)
            if (detectorRef.current) {
              try {
                const hits = await detectorRef.current.detect(v);
                const val = hits.find((h) => h.rawValue?.trim())?.rawValue?.trim();
                if (val) decoded = val;
              } catch {}
            }

            // Engine 2: jsQR fallback (essential for iOS Safari / PWA / Firefox)
            if (!decoded && canvasRef.current) {
              const scale = Math.min(1, 720 / v.videoWidth);
              const w = Math.max(1, Math.round(v.videoWidth * scale));
              const h = Math.max(1, Math.round(v.videoHeight * scale));
              const canvas = canvasRef.current;
              if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
              }
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, w, h);
                const imgData = ctx.getImageData(0, 0, w, h);
                const qr = jsQR(imgData.data, w, h, {
                  inversionAttempts: "attemptBoth",
                });
                if (qr?.data?.trim()) {
                  decoded = qr.data.trim();
                }
              }
            }

            if (decoded && !handledRef.current && seq === runSeqRef.current) {
              handledRef.current = true;
              try {
                navigator.vibrate?.(80);
              } catch {}
              stopStream();
              setCamStatus(`Đã quét: ${decoded}`);
              void submitCode(decoded);
            }
          } finally {
            decodingRef.current = false;
          }
        }, 140);
      } catch (err) {
        if (seq !== runSeqRef.current) return;
        stopStream();
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "SecurityError") {
          setCamStatus(
            "Chưa được cấp quyền Camera. Hãy cho phép quyền Camera trong trình duyệt hoặc dùng \"Chọn ảnh QR từ thư viện\"."
          );
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setCamStatus(
            "Không tìm thấy camera trên thiết bị. Hãy dùng \"Chọn ảnh QR từ thư viện\" hoặc nhập mã bên dưới."
          );
        } else if (name === "NotReadableError" || name === "TrackStartError") {
          setCamStatus(
            "Camera đang bị ứng dụng khác chiếm. Hãy đóng app đó rồi bấm \"Bật lại camera\"."
          );
        } else {
          setCamStatus(
            "Không mở được camera trực tiếp. Hãy bấm \"Chọn ảnh QR từ thư viện\" hoặc nhập mã bên dưới."
          );
        }
      }
    },
    [stopStream, submitCode]
  );

  useEffect(() => {
    if (!open) {
      runSeqRef.current++;
      stopStream();
      return;
    }
    setError(null);
    setManualCode("");
    setCameras([]);
    setActiveDeviceId("");
    void startCamera();
    return () => {
      runSeqRef.current++;
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet & { torch?: boolean }],
      });
      setTorchOn(next);
    } catch {
      setError("Thiết bị không hỗ trợ bật đèn flash từ trình duyệt");
    }
  };

  const handleSwitchCamera = () => {
    if (cameras.length < 2) return;
    const idx = cameras.findIndex((c) => c.deviceId === activeDeviceId);
    const nextCam = cameras[(idx + 1) % cameras.length];
    if (nextCam?.deviceId) {
      void startCamera(nextCam.deviceId);
    }
  };

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setBusy(true);
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Không đọc được file ảnh"));
        el.src = objectUrl;
      });

      const detector = detectorRef.current || getBarcodeDetector();
      detectorRef.current = detector;
      let decoded = "";

      for (const maxDim of [1400, 800]) {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = canvasRef.current || document.createElement("canvas");
        canvasRef.current = canvas;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) continue;
        ctx.drawImage(img, 0, 0, w, h);

        if (detector) {
          try {
            const hits = await detector.detect(canvas);
            const val = hits.find((hit) => hit.rawValue?.trim())?.rawValue?.trim();
            if (val) {
              decoded = val;
              break;
            }
          } catch {}
        }

        const imgData = ctx.getImageData(0, 0, w, h);
        const qr = jsQR(imgData.data, w, h, {
          inversionAttempts: "attemptBoth",
        });
        if (qr?.data?.trim()) {
          decoded = qr.data.trim();
          break;
        }
      }

      if (!decoded) {
        setError("Không đọc được mã QR trong ảnh — hãy chụp rõ & sát tem QR hơn");
        setBusy(false);
        return;
      }

      try {
        navigator.vibrate?.(80);
      } catch {}
      handledRef.current = true;
      setBusy(false);
      void submitCode(decoded);
    } catch {
      setError("Không xử lý được ảnh mã QR");
      setBusy(false);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const quickMatches = useMemo(() => {
    const q = manualCode.trim().toLowerCase();
    if (!q || !machines || machines.length === 0) return [];
    return machines
      .filter((m) =>
        `${m.qrCode} ${m.tenMay} ${m.cum}`.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [manualCode, machines]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-slate-950/95 text-white">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2 font-bold">
          <QrCode className="h-5 w-5 text-sky-400" />
          <span>Quét QR Máy In 3D</span>
        </div>
        <button
          type="button"
          onClick={() => {
            stopStream();
            onClose();
          }}
          className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-200 active:bg-slate-700"
        >
          <X className="h-4 w-4" />
          Thoát
        </button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center p-4">
        <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 p-3">
          {/* Native camera viewfinder */}
          <div className="relative mx-auto aspect-square max-h-[300px] w-full overflow-hidden rounded-xl bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`h-full w-full object-cover ${camActive ? "opacity-100" : "opacity-25"}`}
            />

            {/* Corner scan-frame overlay */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-52 w-52">
                <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-lg border-l-4 border-t-4 border-sky-400" />
                <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-lg border-r-4 border-t-4 border-sky-400" />
                <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-lg border-b-4 border-l-4 border-sky-400" />
                <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-lg border-b-4 border-r-4 border-sky-400" />
              </div>
            </div>

            {!camActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/60 p-4 text-center">
                <Camera className="h-8 w-8 text-sky-400" />
                <p className="text-xs font-medium text-slate-200">{camStatus}</p>
              </div>
            )}
          </div>

          <div className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-xs text-slate-300">
            <Camera className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span>{camStatus}</span>
          </div>

          {/* Camera controls + 1-tap photo QR fallback */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {cameras.length > 1 && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-100 active:bg-slate-700"
              >
                <SwitchCamera className="h-4 w-4 text-sky-400" />
                Đổi camera
              </button>
            )}

            {torchSupported && camActive && (
              <button
                type="button"
                onClick={() => void handleToggleTorch()}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
                  torchOn
                    ? "border-amber-400 bg-amber-500/20 text-amber-200"
                    : "border-slate-700 bg-slate-800 text-slate-100"
                }`}
              >
                <Flashlight className="h-4 w-4" />
                {torchOn ? "Tắt đèn" : "Đèn flash"}
              </button>
            )}

            {!camActive && (
              <button
                type="button"
                onClick={() => void startCamera(activeDeviceId || undefined)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-100 active:bg-slate-700"
              >
                <RefreshCw className="h-4 w-4 text-sky-400" />
                Bật lại camera
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-bold text-white shadow-sm active:bg-sky-700 disabled:opacity-50"
            >
              <ImagePlus className="h-4 w-4" />
              Chọn ảnh QR từ thư viện
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handlePhotoFile(e)}
              className="hidden"
            />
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

        {quickMatches.length > 0 && (
          <div className="mt-2.5 flex w-full max-w-sm flex-wrap gap-1.5">
            {quickMatches.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => void submitCode(m.qrCode)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/90 px-3 py-1 text-xs font-bold text-slate-100 active:bg-slate-700"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    m.status === "Đang in"
                      ? "bg-blue-400"
                      : m.status === "Rảnh"
                      ? "bg-emerald-400"
                      : m.status === "Bảo trì"
                      ? "bg-amber-400"
                      : "bg-red-400"
                  }`}
                />
                <span>{m.qrCode}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
