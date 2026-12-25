"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Save,
  Sparkles,
  Zap,
} from "lucide-react";

export function AiSettingsPanel() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  const [configured, setConfigured] = useState(false);
  const [source, setSource] = useState<"sheet" | "env" | "none">("none");
  const [maskedKey, setMaskedKey] = useState("");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [model, setModel] = useState("gemini-3.5-flash-lite");
  const [enableVision, setEnableVision] = useState(true);
  const [enableTelegramAi, setEnableTelegramAi] = useState(false);
  const [enableVoiceAi, setEnableVoiceAi] = useState(true);
  const [enableUiAlerts, setEnableUiAlerts] = useState(false);
  const [updatedInfo, setUpdatedInfo] = useState("");
  const [learningBusy, setLearningBusy] = useState(false);
  const [learningStats, setLearningStats] = useState<{
    totalPatterns: number;
    hardwareCount: number;
    readyCount: number;
    updatedAt?: string;
  } | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const loadLearningStats = useCallback(async () => {
    try {
      const res = await fetch("/api/ai/classify-error", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.ok) {
        setLearningStats({
          totalPatterns: Number(json.totalPatterns || 0),
          hardwareCount: Number(json.hardwareCount || 0),
          readyCount: Number(json.readyCount || 0),
          updatedAt: json.updatedAt || "",
        });
      }
    } catch {
      // ignore
    }
  }, []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/ai/config", { cache: "no-store" });
      const json = await res.json();
      if (res.ok) {
        setConfigured(Boolean(json.configured));
        setSource(json.source || "none");
        setMaskedKey(json.maskedKey || "");
        setModel(json.model || "gemini-3.5-flash-lite");
        setEnableVision(Boolean(json.enableVision));
        setEnableTelegramAi(Boolean(json.enableTelegramAi));
        setEnableVoiceAi(Boolean(json.enableVoiceAi));
        setEnableUiAlerts(Boolean(json.enableUiAlerts));
        if (json.updatedAt) {
          setUpdatedInfo(
            `${json.updatedAt}${json.updatedBy ? ` • ${json.updatedBy}` : ""}`
          );
        }
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
    void loadLearningStats();
  }, [loadConfig, loadLearningStats]);

  async function handleTrainFromHistory() {
    setLearningBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/ai/classify-error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "learn_from_history" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Không huấn luyện được AI từ lịch sử");
      setLearningStats({
        totalPatterns: Number(json.totalPatterns || 0),
        hardwareCount: Number(json.hardwareCount || 0),
        readyCount: Number(json.readyCount || 0),
        updatedAt: json.updatedAt || "",
      });
      setMsg({
        type: "ok",
        text: `AI đã học xong ${json.totalPatterns} mẫu lỗi xưởng (${json.hardwareCount} lỗi phần cứng cần sửa • ${json.readyCount} lỗi cho máy Rảnh in tiếp luôn).`,
      });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi huấn luyện AI từ lịch sử",
      });
    } finally {
      setLearningBusy(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/ai/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          apiKey: apiKeyInput.trim(),
          model,
          enableVision,
          enableTelegramAi,
          enableVoiceAi,
          enableUiAlerts,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Không lưu được cấu hình AI" });
        return;
      }
      setConfigured(Boolean(json.configured));
      setSource(json.source || "none");
      setMaskedKey(json.maskedKey || "");
      setApiKeyInput("");
      if (json.updatedAt) {
        setUpdatedInfo(
          `${json.updatedAt}${json.updatedBy ? ` • ${json.updatedBy}` : ""}`
        );
      }
      setMsg({ type: "ok", text: json.message || "Đã lưu cấu hình AI" });
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setBusy(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setMsg(null);
    try {
      const res = await fetch("/api/ai/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test",
          apiKey: apiKeyInput.trim() || undefined,
          model,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Test Gemini thất bại" });
        return;
      }
      setMsg({ type: "ok", text: json.message || "Kết nối Gemini thành công!" });
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối kiểm tra Gemini" });
    } finally {
      setTesting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-violet-200 bg-white p-3.5 shadow-sm space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-extrabold text-slate-900">
              Cấu hình Trí tuệ nhân tạo (Gemini AI)
            </div>
            <div className="text-[11px] text-slate-500">
              Đọc cân tự động, chẩn đoán ảnh lỗi, giọng nói &amp; hỏi đáp điều hành
            </div>
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
            configured
              ? "bg-emerald-50 text-emerald-700"
              : "bg-amber-50 text-amber-800"
          }`}
        >
          <CheckCircle2 className="h-3 w-3" />
          {configured ? `Đã bật (${model})` : "Phân tích nội bộ"}
        </span>
      </div>

      {msg && (
        <div
          className={`rounded-xl px-3 py-2 text-xs font-semibold ${
            msg.type === "ok"
              ? "bg-emerald-50 text-emerald-700"
              : "bg-red-50 text-red-700"
          }`}
        >
          {msg.text}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-3 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Đang tải cấu hình AI...
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-[11px] font-bold text-slate-700">
                Gemini API Key{" "}
                {maskedKey ? `(Đang dùng: ${maskedKey} • nguồn ${source})` : "(Chưa gắn)"}
              </label>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-700"
              >
                Lấy key tại AI Studio
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={
                maskedKey
                  ? "Để trống để giữ nguyên API Key hiện tại, hoặc dán key mới..."
                  : "Dán Gemini API Key (AIzaSy...) vào đây"
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-700">
              Model Gemini sử dụng
            </label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
            >
              <option value="gemini-3.5-flash-lite">
                gemini-3.5-flash-lite (Khuyên dùng — nhanh nhất, Vision &amp; Free Tier)
              </option>
              <option value="gemini-3.5-flash">
                gemini-3.5-flash (Cân bằng phân tích sâu &amp; Vision)
              </option>
              <option value="gemini-3.8-flash">
                gemini-3.8-flash (Mạnh nhất cho báo cáo &amp; phân tích điều hành)
              </option>
            </select>
          </div>

          <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">
            <label className="flex items-center justify-between gap-2 font-semibold text-slate-800">
              <span>AI Vision (Đọc số cân + Chẩn đoán ảnh lỗi + Đếm cuộn nhựa)</span>
              <input
                type="checkbox"
                checked={enableVision}
                onChange={(e) => setEnableVision(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between gap-2 font-semibold text-slate-800">
              <span>Hiện thông báo &amp; cảnh báo tự động của Trợ lý AI trên màn hình</span>
              <input
                type="checkbox"
                checked={enableUiAlerts}
                onChange={(e) => setEnableUiAlerts(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between gap-2 font-semibold text-slate-800">
              <span>AI viết nhận xét điều hành cuối tin Báo cáo Telegram</span>
              <input
                type="checkbox"
                checked={enableTelegramAi}
                onChange={(e) => setEnableTelegramAi(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between gap-2 font-semibold text-slate-800">
              <span>AI chuẩn hóa Giọng nói (Sửa máy / Báo lỗi bằng giọng nói)</span>
              <input
                type="checkbox"
                checked={enableVoiceAi}
                onChange={(e) => setEnableVoiceAi(e.target.checked)}
              />
            </label>
          </div>

          {updatedInfo && (
            <div className="text-[11px] text-slate-500">
              Cập nhật lần cuối: {updatedInfo}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Lưu cấu hình AI
            </button>
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTest()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 px-3 py-2.5 text-xs font-bold text-violet-800 disabled:opacity-50"
            >
              {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
              Test Gemini
            </button>
          </div>

          <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs">
            <div className="font-extrabold text-emerald-950">
              AI Học Phân loại Lỗi Máy (Phần cứng vs Rảnh in tiếp)
            </div>
            <div className="text-[11px] text-emerald-900">
              {learningStats
                ? `Đã học ${learningStats.totalPatterns} mẫu lỗi: ${learningStats.hardwareCount} lỗi phần cứng cần sửa • ${learningStats.readyCount} lỗi cho máy Rảnh in tiếp luôn${
                    learningStats.updatedAt ? ` (cập nhật: ${learningStats.updatedAt})` : ""
                  }.`
                : "Chưa có dữ liệu thống kê học lỗi."}
            </div>
            <button
              type="button"
              disabled={learningBusy}
              onClick={() => void handleTrainFromHistory()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400 bg-white px-3 py-2 text-xs font-bold text-emerald-800 active:bg-emerald-100 disabled:opacity-50"
            >
              {learningBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              Cho AI học từ lịch sử xưởng
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
