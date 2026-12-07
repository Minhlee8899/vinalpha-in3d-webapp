"use client";

import { useState } from "react";
import { Camera, ExternalLink, Loader2, Trash2, X, ZoomIn } from "lucide-react";

export interface PhotoItem {
  url: string;
  label: string;
}

export function ImageLightbox({
  photo,
  onClose,
}: {
  photo: PhotoItem | null;
  onClose: () => void;
}) {
  if (!photo) return null;
  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-slate-950/95 text-white"
      onClick={onClose}
    >
      <div
        className="flex items-center justify-between border-b border-slate-800 px-4 py-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="truncate text-sm font-bold">{photo.label}</div>
        <div className="flex items-center gap-2">
          <a
            href={photo.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-sky-300"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Mở gốc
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
      <div className="flex flex-1 items-center justify-center overflow-auto p-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.url}
          alt={photo.label}
          referrerPolicy="no-referrer"
          className="max-h-full max-w-full rounded-xl object-contain"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
    </div>
  );
}

export function PhotoStrip({ items }: { items: PhotoItem[] }) {
  const [active, setActive] = useState<PhotoItem | null>(null);
  const valid = items.filter((x) => x.url && x.url.trim().length > 0);
  if (valid.length === 0) return null;

  return (
    <>
      <div className="flex flex-wrap gap-2 pt-1">
        {valid.map((item, idx) => (
          <button
            key={`${item.label}-${idx}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActive(item);
            }}
            className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-left shadow-sm"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.url}
              alt={item.label}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-16 w-16 object-cover transition group-hover:scale-105"
            />
            <span className="absolute bottom-0 left-0 right-0 flex items-center justify-between bg-slate-950/70 px-1.5 py-0.5 text-[9px] font-bold text-white">
              <span className="truncate">{item.label}</span>
              <ZoomIn className="h-2.5 w-2.5 shrink-0" />
            </span>
          </button>
        ))}
      </div>
      <ImageLightbox photo={active} onClose={() => setActive(null)} />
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

  // Fallback downscale to 600px if photo is unusually busy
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
}: {
  label: string;
  source: string;
  value: string;
  onChange: (url: string) => void;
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
            onClick={() => onChange("")}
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
            className="h-14 w-14 rounded-lg object-cover border border-slate-200"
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
