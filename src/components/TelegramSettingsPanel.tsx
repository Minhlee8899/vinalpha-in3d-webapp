"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  CheckCircle2,
  Loader2,
  Radar,
  Save,
  Send,
} from "lucide-react";

interface DiscoveredChat {
  id: string;
  title: string;
  type: string;
}

export function TelegramSettingsPanel() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [sendingType, setSendingType] = useState<string | null>(null);

  const [configured, setConfigured] = useState(false);
  const [hasToken, setHasToken] = useState(false);
  const [maskedToken, setMaskedToken] = useState("");
  const [botTokenInput, setBotTokenInput] = useState("");

  const [chatIdBaoTri, setChatIdBaoTri] = useState("");
  const [chatIdSlicing, setChatIdSlicing] = useState("");
  const [chatIdKetCa, setChatIdKetCa] = useState("");
  const [enableBaoTri, setEnableBaoTri] = useState(true);
  const [enableSlicing, setEnableSlicing] = useState(true);
  const [enableKetCa, setEnableKetCa] = useState(true);
  const [updatedInfo, setUpdatedInfo] = useState("");

  const [discoveredChats, setDiscoveredChats] = useState<DiscoveredChat[]>([]);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const loadConfig = useCallback(async (discover = false) => {
    if (discover) setDiscovering(true);
    else setLoading(true);
    setMsg(null);
    try {
      const res = await fetch(
        `/api/telegram/config${discover ? "?discover=1" : ""}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok) {
        setMsg({
          type: "err",
          text: json.error || "Không tải được cấu hình Telegram",
        });
        return;
      }
      setConfigured(Boolean(json.configured));
      setHasToken(Boolean(json.hasToken));
      setMaskedToken(json.maskedToken || "");
      setChatIdBaoTri(json.chatIdBaoTri || "");
      setChatIdSlicing(json.chatIdSlicing || "");
      setChatIdKetCa(json.chatIdKetCa || "");
      setEnableBaoTri(Boolean(json.enableBaoTri));
      setEnableSlicing(Boolean(json.enableSlicing));
      setEnableKetCa(Boolean(json.enableKetCa));
      if (json.updatedAt) {
        setUpdatedInfo(
          `${json.updatedAt}${json.updatedBy ? ` • ${json.updatedBy}` : ""}`
        );
      }
      if (discover) {
        setDiscoveredChats(json.discoveredChats || []);
        if (json.discoverNote) {
          setMsg({ type: "err", text: json.discoverNote });
        } else if ((json.discoveredChats || []).length > 0) {
          setMsg({
            type: "ok",
            text: `Tìm thấy ${json.discoveredChats.length} nhóm Telegram — bấm chọn để gán Chat ID.`,
          });
        }
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setLoading(false);
      setDiscovering(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig(false);
  }, [loadConfig]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/telegram/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botToken: botTokenInput.trim(),
          chatIdBaoTri,
          chatIdSlicing,
          chatIdKetCa,
          enableBaoTri,
          enableSlicing,
          enableKetCa,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Không lưu được cấu hình" });
        return;
      }
      setConfigured(Boolean(json.configured));
      setHasToken(Boolean(json.hasToken));
      setMaskedToken(json.maskedToken || "");
      setBotTokenInput("");
      if (json.updatedAt) {
        setUpdatedInfo(
          `${json.updatedAt}${json.updatedBy ? ` • ${json.updatedBy}` : ""}`
        );
      }
      setMsg({
        type: "ok",
        text: "Đã lưu cấu hình Telegram lên Google Sheet.",
      });
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối khi lưu cấu hình" });
    } finally {
      setBusy(false);
    }
  }

  async function handleSendReport(type: "test" | "shift" | "daily" | "weekly") {
    setSendingType(type);
    setMsg(null);
    try {
      const res = await fetch("/api/telegram/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Gửi Telegram thất bại" });
      } else {
        setMsg({
          type: "ok",
          text: json.message || "Đã gửi tin Telegram thành công!",
        });
      }
    } catch {
      setMsg({ type: "err", text: "Lỗi kết nối khi gửi Telegram" });
    } finally {
      setSendingType(null);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-blue-600" />
          <span className="text-sm font-extrabold text-slate-900">
            Thông báo &amp; Báo cáo Telegram
          </span>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
            configured
              ? "bg-emerald-100 text-emerald-800"
              : "bg-amber-100 text-amber-800"
          }`}
        >
          {configured && <CheckCircle2 className="h-3 w-3" />}
          {configured ? "Đã kết nối" : "Chưa cấu hình"}
        </span>
      </div>

      <p className="text-[11px] leading-relaxed text-slate-500">
        Dùng lại ngay Bot <b className="text-slate-700">@vinalpha_in3d_bot</b> và 3 Chat ID nhóm cũ từ AppSheet (Bảo trì / Slicing / Kết ca). Web sẽ tự động bắn cảnh báo tức thì &amp; báo cáo tổng hợp hằng ngày lúc 08:00.
      </p>

      {msg && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
            msg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {msg.text}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-6 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Đang tải cấu hình Telegram...
        </div>
      ) : (
        <>
          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Bot Token {hasToken && `(đang lưu: ${maskedToken})`}
              </label>
              <input
                type="password"
                value={botTokenInput}
                onChange={(e) => setBotTokenInput(e.target.value)}
                placeholder={
                  hasToken
                    ? "Để trống nếu giữ nguyên Bot Token hiện tại"
                    : "Dán HTTP API Token từ @BotFather..."
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="space-y-2.5">
              {/* Group 1: Bảo trì / Máy lỗi */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    1. Nhóm Bảo trì / Máy lỗi
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                    <input
                      type="checkbox"
                      checked={enableBaoTri}
                      onChange={(e) => setEnableBaoTri(e.target.checked)}
                    />
                    Bật
                  </label>
                </div>
                <input
                  type="text"
                  value={chatIdBaoTri}
                  onChange={(e) => setChatIdBaoTri(e.target.value)}
                  placeholder="Chat ID (VD: -100...)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                />
              </div>

              {/* Group 2: Slicing */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    2. Nhóm Slicing / Cắt file &amp; In bù
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                    <input
                      type="checkbox"
                      checked={enableSlicing}
                      onChange={(e) => setEnableSlicing(e.target.checked)}
                    />
                    Bật
                  </label>
                </div>
                <input
                  type="text"
                  value={chatIdSlicing}
                  onChange={(e) => setChatIdSlicing(e.target.value)}
                  placeholder="Chat ID (VD: -100...)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                />
              </div>

              {/* Group 3: Kết ca / Kho */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    3. Nhóm Kết ca / Báo cáo &amp; Tồn kho
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                    <input
                      type="checkbox"
                      checked={enableKetCa}
                      onChange={(e) => setEnableKetCa(e.target.checked)}
                    />
                    Bật
                  </label>
                </div>
                <input
                  type="text"
                  value={chatIdKetCa}
                  onChange={(e) => setChatIdKetCa(e.target.value)}
                  placeholder="Chat ID (VD: -100...)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white shadow-sm active:bg-blue-700 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {busy ? "Đang lưu..." : "Lưu cấu hình Telegram"}
              </button>
              <button
                type="button"
                disabled={discovering}
                onClick={() => void loadConfig(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 active:bg-slate-50 disabled:opacity-60"
              >
                <Radar className="h-3.5 w-3.5 text-blue-600" />
                {discovering ? "Đang dò..." : "Dò nhóm"}
              </button>
            </div>
          </form>

          {discoveredChats.length > 0 && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-2.5 space-y-2">
              <div className="text-[11px] font-extrabold text-blue-900">
                Nhóm vừa tương tác với Bot (bấm gán nhanh):
              </div>
              {discoveredChats.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-slate-900">
                      {c.title}
                    </div>
                    <div className="font-mono text-slate-500">{c.id}</div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setChatIdBaoTri(c.id)}
                      className="rounded-md bg-red-50 px-2 py-1 font-bold text-red-700"
                    >
                      Bảo trì
                    </button>
                    <button
                      type="button"
                      onClick={() => setChatIdSlicing(c.id)}
                      className="rounded-md bg-purple-50 px-2 py-1 font-bold text-purple-700"
                    >
                      Slicing
                    </button>
                    <button
                      type="button"
                      onClick={() => setChatIdKetCa(c.id)}
                      className="rounded-md bg-blue-50 px-2 py-1 font-bold text-blue-700"
                    >
                      Kết ca
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 1-tap Report & Test Action Bar */}
          <div className="border-t border-slate-100 pt-3 space-y-2">
            <div className="text-xs font-extrabold text-slate-700">
              Gửi nhanh lên Telegram
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={sendingType !== null}
                onClick={() => void handleSendReport("test")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-800 active:bg-slate-100 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5 text-sky-600" />
                {sendingType === "test" ? "Đang gửi..." : "Test gửi tin"}
              </button>
              <button
                type="button"
                disabled={sendingType !== null}
                onClick={() => void handleSendReport("shift")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-2 text-xs font-bold text-blue-800 active:bg-blue-100 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sendingType === "shift" ? "Đang gửi..." : "Báo cáo Ca hiện tại"}
              </button>
              <button
                type="button"
                disabled={sendingType !== null}
                onClick={() => void handleSendReport("daily")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs font-bold text-emerald-800 active:bg-emerald-100 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sendingType === "daily" ? "Đang gửi..." : "Tổng hợp Ngày"}
              </button>
              <button
                type="button"
                disabled={sendingType !== null}
                onClick={() => void handleSendReport("weekly")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-2 text-xs font-bold text-indigo-800 active:bg-indigo-100 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sendingType === "weekly" ? "Đang gửi..." : "KPI 7 ngày"}
              </button>
            </div>
          </div>

          {updatedInfo && (
            <div className="text-[11px] text-slate-400">
              Cập nhật lần cuối: {updatedInfo}
            </div>
          )}
        </>
      )}
    </div>
  );
}
