"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";

export type PhotoStage = "done" | "handover" | "error" | "cut" | "doc";

export interface PhotoItem {
  url: string;
  label: string;
  stage?: PhotoStage;
}

function stageBadgeColor(stage?: PhotoStage) {
  switch (stage) {
    case "done":
      return "bg-emerald-600/90 text-white";
    case "handover":
      return "bg-orange-600/90 text-white";
    case "error":
      return "bg-red-600/90 text-white";
    case "cut":
      return "bg-purple-600/90 text-white";
    case "doc":
      return "bg-blue-600/90 text-white";
    default:
      return "bg-slate-950/75 text-white";
  }
}

function dedupPhotos(items: PhotoItem[]): PhotoItem[] {
  const seen = new Set<string>();
  const out: PhotoItem[] = [];
  for (const x of items) {
    const url = String(x.url || "").trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ ...x, url });
  }
  return out;
}

export function ImageLightbox({
  photos,
  initialIndex,
  onClose,
}: {
  photos: PhotoItem[] | null;
  initialIndex?: number;
  onClose: () => void;
}) {
  const [idx, setIdx] = useState(initialIndex || 0);
  if (!photos || photos.length === 0) return null;
  const safeIdx = Math.max(0, Math.min(idx, photos.length - 1));
  const photo = photos[safeIdx];

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-slate-950/95 text-white"
      onClick={onClose}
    >
      <div
        className="flex items-center justify-between border-b border-slate-800 px-4 py-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${stageBadgeColor(
              photo.stage
            )}`}
          >
            {photo.label}
          </span>
          {photos.length > 1 && (
            <span className="text-xs font-semibold text-slate-400">
              {safeIdx + 1} / {photos.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <a
            href={photo.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-sky-300"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Mở ảnh gốc
          </a>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-200"
          >
            <X className="h-4 w-4" />
            Đóng
          </button>
        </div>
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-auto p-3">
        {photos.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIdx((prev) => (prev - 1 + photos.length) % photos.length);
            }}
            className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-slate-900/80 p-2 text-white shadow-lg"
            title="Ảnh trước"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.url}
          alt={photo.label}
          referrerPolicy="no-referrer"
          className="max-h-full max-w-full rounded-xl object-contain"
          onClick={(e) => e.stopPropagation()}
        />

        {photos.length > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIdx((prev) => (prev + 1) % photos.length);
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-slate-900/80 p-2 text-white shadow-lg"
            title="Ảnh tiếp"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>
    </div>
  );
}

export function PhotoStrip({
  items,
  size = "md",
}: {
  items: PhotoItem[];
  size?: "sm" | "md" | "lg";
}) {
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});
  const valid = dedupPhotos(items).filter((x) => !brokenUrls[x.url]);
  if (valid.length === 0) return null;

  const dimClass =
    size === "sm" ? "h-16 w-16" : size === "lg" ? "h-24 w-24" : "h-20 w-20";

  return (
    <>
      <div className="flex flex-wrap gap-2 pt-1.5">
        {valid.map((item, idx) => (
          <button
            key={`${item.url}-${idx}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenIdx(idx);
            }}
            className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-left shadow-sm"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.url}
              alt={item.label}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() =>
                setBrokenUrls((prev) => ({ ...prev, [item.url]: true }))
              }
              className={`${dimClass} object-cover transition group-hover:scale-105`}
            />
            <span
              className={`absolute bottom-0 left-0 right-0 flex items-center justify-between px-1.5 py-0.5 text-[9px] font-bold ${stageBadgeColor(
                item.stage
              )}`}
            >
              <span className="truncate">{item.label}</span>
              <ZoomIn className="h-2.5 w-2.5 shrink-0" />
            </span>
          </button>
        ))}
      </div>
      {openIdx !== null && (
        <ImageLightbox
          photos={valid}
          initialIndex={openIdx}
          onClose={() => setOpenIdx(null)}
        />
      )}
    </>
  );
}

export function DeckThumb({ items }: { items: PhotoItem[] }) {
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});
  const valid = dedupPhotos(items).filter((x) => !brokenUrls[x.url]);
  if (valid.length === 0) return null;

  const cover = valid[0];
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpenIdx(0);
        }}
        className="relative h-[84px] w-[84px] shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm active:scale-95"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={cover.url}
          alt={cover.label}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() =>
            setBrokenUrls((prev) => ({ ...prev, [cover.url]: true }))
          }
          className="h-full w-full object-cover"
        />
        {valid.length > 1 && (
          <span className="absolute right-1 top-1 rounded-full bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
            +{valid.length - 1}
          </span>
        )}
        <span
          className={`absolute bottom-0 left-0 right-0 truncate px-1.5 py-0.5 text-center text-[9px] font-extrabold ${stageBadgeColor(
            cover.stage
          )}`}
        >
          {cover.label}
        </span>
      </button>
      {openIdx !== null && (
        <ImageLightbox
          photos={valid}
          initialIndex={openIdx}
          onClose={() => setOpenIdx(null)}
        />
      )}
    </>
  );
}

// Keep a single small frame. Only encode the final JPEG as base64.
function frame(source: CanvasImageSource, width: number, height: number) {
  if (!width || !height) throw new Error("Camera chưa sẵn sàng.");
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 900 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ nén ảnh.");
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function galleryFrame(file: File) {
  if (file.type && !file.type.startsWith("image/")) throw new Error("Vui lòng chọn tệp ảnh.");
  if (typeof createImageBitmap === "function") {
    try {
      const small = await createImageBitmap(file, { resizeWidth: 900, resizeQuality: "medium" });
      try { return frame(small, small.width, small.height); }
      finally { small.close(); }
    } catch { /* Fall back for formats and browsers without bitmap resizing. */ }
  }
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    return frame(image, image.naturalWidth, image.naturalHeight);
  } finally {
    image.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}

async function compressFrame(canvas: HTMLCanvasElement) {
  try {
    for (let step = 0; step < 5; step++) {
      const jpeg = await new Promise<Blob | null>(resolve =>
        canvas.toBlob(resolve, "image/jpeg", step === 0 ? 0.76 : 0.62));
      if (jpeg && jpeg.size <= 36000) {
        return await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Không đọc được ảnh."));
          reader.readAsDataURL(jpeg);
        });
      }
      const next = document.createElement("canvas");
      next.width = Math.max(1, Math.round(canvas.width * 0.8));
      next.height = Math.max(1, Math.round(canvas.height * 0.8));
      const ctx = next.getContext("2d");
      if (!ctx) break;
      ctx.drawImage(canvas, 0, 0, next.width, next.height);
      canvas.width = canvas.height = 0;
      canvas = next;
    }
    throw new Error("Không nén được ảnh. Vui lòng chọn ảnh khác.");
  } finally {
    canvas.width = canvas.height = 0;
  }
}

function LiveCamera({ label, close, take }: {
  label: string;
  close: () => void;
  take: (canvas: HTMLCanvasElement) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [frameError, setFrameError] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const modal = dialog.current!;
    const player = video.current!;
    let disposed = false;
    let stream: MediaStream | undefined;
    function release() {
      if (disposed) return;
      disposed = true;
      stream?.getTracks().forEach(track => track.stop());
      player.srcObject = null;
    }
    function leave() {
      release();
      close();
    }
    function visibility() {
      if (document.hidden) leave();
    }
    async function open() {
      try {
        modal.showModal();
        const input = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 960, max: 1280 },
            height: { ideal: 720, max: 1280 }, frameRate: { ideal: 15 } },
        });
        if (disposed) {
          input.getTracks().forEach(track => track.stop());
          return;
        }
        stream = input;
        input.getVideoTracks()[0]?.addEventListener("ended", leave, { once: true });
        player.srcObject = input;
        await player.play();
      } catch (e) {
        if (disposed) return;
        release();
        setError(e instanceof DOMException && e.name === "NotAllowedError"
          ? "Hãy cho phép truy cập camera hoặc chọn ảnh từ thư viện."
          : "Không mở được camera. Hãy đóng ứng dụng đang dùng camera hoặc chọn ảnh từ thư viện.");
      }
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", leave);
    void open();
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", leave);
      release();
      modal.close();
    };
  }, [close]);

  return (
    <dialog ref={dialog} aria-label={label} onCancel={close}
      className="m-auto w-[94vw] max-w-lg rounded-2xl bg-slate-950 p-3 text-white backdrop:bg-black/80">
      <div className="mb-2 flex items-center justify-between gap-2">
        <strong className="text-sm">{label}</strong>
        <button type="button" onClick={close} className="rounded-lg bg-slate-700 px-4 py-2">Đóng</button>
      </div>
      {error ? <p role="alert" className="py-5 text-sm text-amber-200">{error}</p> : <>
        {frameError && <p role="alert">{frameError}</p>}
        <video ref={video} playsInline autoPlay muted onCanPlay={() => setReady(true)}
          className="max-h-[60dvh] w-full rounded-xl bg-black object-contain" />
        <button type="button" disabled={!ready}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 font-bold disabled:opacity-60"
          onClick={() => {
            const v = video.current;
            if (v && v.readyState >= 2 && v.videoWidth) {
              try {
                const canvas = frame(v, v.videoWidth, v.videoHeight);
                v.srcObject = null;
                close();
                take(canvas);
              } catch {
                setFrameError("Không lấy được khung hình. Hãy chụp lại hoặc chọn ảnh từ thư viện.");
              }
            }
          }}>
          <Camera className="h-5 w-5" />{ready ? "Chụp ảnh" : "Đang mở camera…"}
        </button>
      </>}
    </dialog>
  );
}

function UploadProgress() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal?.();
    return () => el.close?.();
  }, []);
  return <dialog ref={ref} onCancel={e => e.preventDefault()}
    className="m-auto rounded-xl p-4 text-sm font-semibold text-blue-800 backdrop:bg-slate-950/40">
    <span role="status" className="flex items-center gap-2">
      <Loader2 className="h-5 w-5 animate-spin" /> Đang nén và tải ảnh…
    </span>
  </dialog>;
}

export function PhotoCaptureInput({
  label,
  source,
  value,
  onChange,
  onDataUrlReady,
}: {
  label: string;
  source: string;
  value: string;
  onChange: (url: string) => void;
  onDataUrlReady?: (dataUrl: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [camera, setCamera] = useState(false);
  const close = useCallback(() => setCamera(false), []);
  const pending = useRef<AbortController | null>(null);
  const [retry, setRetry] = useState("");
  useEffect(() => () => pending.current?.abort(), []);

  async function upload(input: File | HTMLCanvasElement | string) {
    if (pending.current) return;
    const request = new AbortController();
    pending.current = request;
    const timeout = window.setTimeout(() => {
      request.abort();
      setErr("Tải ảnh quá lâu. Hãy kiểm tra mạng rồi thử lại.");
    }, 45000);
    if (typeof input !== "string") setRetry("");
    setUploading(true);
    setErr(null);
    try {
      let dataUrl: string;
      if (typeof input === "string") dataUrl = input;
      else {
        const canvas = input instanceof File ? await galleryFrame(input) : input;
        dataUrl = await compressFrame(canvas);
      }
      if (request.signal.aborted) return;
      setRetry(dataUrl);
      const res = await fetch("/api/upload-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl, source }),
        signal: request.signal,
      });
      const json = await res.json();
      if (!res.ok || !json.url) {
        throw new Error(json.error || "Tải ảnh thất bại");
      }
      if (request.signal.aborted) return;
      setRetry("");
      onDataUrlReady?.(dataUrl);
      onChange(json.url);
    } catch (e2) {
      if (request.signal.aborted) return;
      setErr(e2 instanceof TypeError || e2 instanceof SyntaxError
        ? "Chưa tải được ảnh. Kiểm tra mạng rồi thử lại."
        : e2 instanceof Error ? e2.message : "Lỗi xử lý ảnh");
    } finally {
      window.clearTimeout(timeout);
      pending.current = null;
      setUploading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-600">{label}</label>
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              onDataUrlReady?.("");
            }}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600"
          >
            <Trash2 className="h-3 w-3" />
            Xóa ảnh
          </button>
        )}
      </div>

      {value ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt={label}
            className="h-14 w-14 rounded-lg border border-slate-200 object-cover"
          />
          <div className="text-xs font-semibold text-emerald-800">
            Đã tải ảnh lên — sẵn sàng lưu
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {uploading ? (
            <UploadProgress />
          ) : <>
            <button type="button" className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 py-3 text-sm font-bold text-white"
              onClick={() => {
                setErr(null);
                if (!navigator.mediaDevices?.getUserMedia || !window.HTMLDialogElement?.prototype.showModal) {
                  setErr("Camera chưa được hỗ trợ. Hãy chọn ảnh từ thư viện.");
                } else setCamera(true);
              }}>
              <Camera className="h-4 w-4" /> Chụp ảnh
            </button>
            <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 px-3 py-3 text-sm font-bold text-slate-700 focus-within:ring">
              Thư viện
              <input type="file" accept="image/*" className="sr-only" aria-label={`Chọn ${label} từ thư viện`}
                onChange={e => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void upload(file);
                }} />
            </label>
            {retry && <button type="button" className="text-sm font-bold text-blue-700"
              onClick={() => void upload(retry)}>Tải lại ảnh vừa chụp</button>}
          </>}
          {camera && <LiveCamera label={label} close={close} take={canvas => void upload(canvas)} />}
        </div>
      )}

      {err && <div className="text-[11px] font-semibold text-red-600">{err}</div>}
    </div>
  );
}
