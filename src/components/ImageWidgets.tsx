"use client";

import { useState } from "react";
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

async function compressImageToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxDim = 900;
  let w = bitmap.width;
  let h = bitmap.height;
  if (w > maxDim || h > maxDim) {
    const scale = Math.min(maxDim / w, maxDim / h);
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Trình duyệt không hỗ trợ nén ảnh");
  }
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  for (const quality of [0.74, 0.55, 0.4, 0.28]) {
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrl.length <= 46000) return dataUrl;
  }

  const w2 = Math.max(1, Math.round(w * 0.65));
  const h2 = Math.max(1, Math.round(h * 0.65));
  const c2 = document.createElement("canvas");
  c2.width = w2;
  c2.height = h2;
  const ctx2 = c2.getContext("2d");
  if (ctx2) {
    ctx2.drawImage(canvas, 0, 0, w2, h2);
    const small = c2.toDataURL("image/jpeg", 0.45);
    if (small.length <= 48000) return small;
  }
  throw new Error("Ảnh quá nặng, vui lòng chụp lại gần hơn");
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

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setErr(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      onDataUrlReady?.(dataUrl);
      const res = await fetch("/api/upload-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl, source }),
      });
      const json = await res.json();
      if (!res.ok || !json.url) {
        throw new Error(json.error || "Tải ảnh thất bại");
      }
      onChange(json.url);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Lỗi xử lý ảnh");
    } finally {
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
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100">
          {uploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              Đang nén &amp; tải ảnh...
            </>
          ) : (
            <>
              <Camera className="h-4 w-4 text-blue-600" />
              Chụp / Chọn {label}
            </>
          )}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            disabled={uploading}
            onChange={(e) => void handleFile(e)}
            className="hidden"
          />
        </label>
      )}

      {err && <div className="text-[11px] font-semibold text-red-600">{err}</div>}
    </div>
  );
}
