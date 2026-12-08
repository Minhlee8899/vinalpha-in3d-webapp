"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Bot,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  ExternalLink,
  Layers,
  Loader2,
  MessageSquare,
  Package,
  Play,
  Send,
  Settings,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { FactoryAiInsights } from "@/lib/ai-analytics";
import type { AiAgentTrace, AiProposedAction } from "@/lib/ai-tools";
import type { MachineInfo } from "@/lib/factory";
import { SHIFT_LABELS, type ShiftName } from "@/lib/shift";
import type { AppViewRoute } from "./AppDrawerMenu";

type AiSubTab = "chat" | "alerts" | "forecast" | "dispatch";

interface ChatTurn {
  role: "user" | "assistant";
  text: string;
  mode?: string;
  questionAsked?: string;
  trace?: AiAgentTrace;
}

const QUICK_PROMPTS = [
  "Xếp hạng top nhân viên in nhiều Kg nhất & tỷ lệ lỗi từng người",
  "So sánh hiệu suất & tỷ lệ hao hụt theo công thức giữa 5 cụm máy",
  "Tính số máy cần huy động để in hết dự án đang chậm trong 3 ngày",
  "So sánh tỷ lệ lỗi 3 Ca trong 3 ngày gần nhất & nguyên nhân chính",
  "Cân đối tồn kho nhựa tổng với tổng nhựa dự kiến cần cho các dự án",
];

function renderInlineFormatted(line: string) {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-extrabold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] font-semibold text-violet-800"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function FormattedAiAnswer({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <div className="space-y-1 text-xs leading-relaxed text-slate-800">
      {lines.map((raw, idx) => {
        const line = raw.trim();
        if (!line) return <div key={idx} className="h-1" />;
        const headingMatch = /^#{1,4}\s+(.+)$/.exec(line);
        if (headingMatch) {
          return (
            <div
              key={idx}
              className="pt-1 text-xs font-extrabold text-slate-950"
            >
              {renderInlineFormatted(headingMatch[1])}
            </div>
          );
        }
        const bulletMatch = /^[-*•]\s+(.+)$/.exec(line);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />
              <div className="min-w-0 flex-1">
                {renderInlineFormatted(bulletMatch[1])}
              </div>
            </div>
          );
        }
        return <div key={idx}>{renderInlineFormatted(line)}</div>;
      })}
    </div>
  );
}

export function AiHubView({
  insights,
  machines,
  canManage = false,
  onSelectMachine,
  onNavigateRoute,
  onAfterMutate,
  onOpenSettings,
}: {
  insights?: FactoryAiInsights | null;
  machines: MachineInfo[];
  canManage?: boolean;
  onSelectMachine: (m: MachineInfo) => void;
  onNavigateRoute?: (route: AppViewRoute) => void;
  onAfterMutate?: () => Promise<void>;
  onOpenSettings?: () => void;
}) {
  const [subTab, setSubTab] = useState<AiSubTab>("chat");
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);
  const [chatMode, setChatMode] = useState<string | null>(null);
  const [expandedTraces, setExpandedTraces] = useState<Record<number, boolean>>({});
  const [actionBusyKey, setActionBusyKey] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<
    Record<number, { type: "ok" | "err"; text: string }>
  >({});

  const machineById = new Map(machines.map((m) => [m.id, m]));
  const machineByName = new Map(machines.map((m) => [m.tenMay, m]));

  function findMachine(key: string): MachineInfo | undefined {
    const clean = key.trim().toLowerCase();
    return (
      machineById.get(key) ||
      machineByName.get(key) ||
      machines.find(
        (m) =>
          m.tenMay.toLowerCase() === clean ||
          m.qrCode.toLowerCase() === clean ||
          m.id.toLowerCase() === clean
      )
    );
  }

  async function askQuestion(qText: string) {
    const clean = qText.trim();
    if (!clean || asking) return;
    setQuestion("");
    setAsking(true);
    const nextHistory: ChatTurn[] = [...chatHistory, { role: "user", text: clean }];
    setChatHistory(nextHistory);
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: clean,
          history: nextHistory.slice(-6).map((x) => ({ role: x.role, text: x.text })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setChatHistory([
          ...nextHistory,
          { role: "assistant", text: json.error || "Không trả lời được lúc này." },
        ]);
        return;
      }
      setChatMode(json.mode === "gemini" ? json.model || "Gemini" : "Phân tích nội bộ");
      const warnPrefix = json.warning ? `⚠️ ${json.warning}\n\n` : "";
      setChatHistory([
        ...nextHistory,
        {
          role: "assistant",
          text: `${warnPrefix}${json.answer || ""}`,
          mode: json.mode,
          questionAsked: clean,
          trace: json.trace,
        },
      ]);
    } catch {
      setChatHistory([
        ...nextHistory,
        { role: "assistant", text: "Lỗi kết nối máy chủ AI." },
      ]);
    } finally {
      setAsking(false);
    }
  }

  async function executeProposedAction(
    turnIdx: number,
    actionKey: string,
    action: AiProposedAction
  ) {
    if (action.type === "open_machine") {
      const found = findMachine(action.machineKey);
      if (found) {
        onSelectMachine(found);
      } else {
        setActionFeedback((prev) => ({
          ...prev,
          [turnIdx]: {
            type: "err",
            text: `Không tìm thấy máy "${action.machineKey}"`,
          },
        }));
      }
      return;
    }

    if (action.type === "navigate_view") {
      if (onNavigateRoute) {
        onNavigateRoute(action.route as AppViewRoute);
      }
      return;
    }

    if (action.type === "allocate_clusters") {
      setActionBusyKey(actionKey);
      try {
        const res = await fetch("/api/allocations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            duAn: action.duAn,
            cumChiTiet: action.cumChiTiet,
            clusters: action.clusters,
            ghiChu: "Phân bổ nhanh theo đề xuất AI",
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Không gán được cụm");
        setActionFeedback((prev) => ({
          ...prev,
          [turnIdx]: {
            type: "ok",
            text: json.message || `Đã gán cụm cho ${action.cumChiTiet}`,
          },
        }));
        if (onAfterMutate) await onAfterMutate();
      } catch (err) {
        setActionFeedback((prev) => ({
          ...prev,
          [turnIdx]: {
            type: "err",
            text: err instanceof Error ? err.message : "Lỗi gán cụm",
          },
        }));
      } finally {
        setActionBusyKey(null);
      }
      return;
    }

    if (action.type === "send_telegram_report") {
      const turn = chatHistory[turnIdx];
      await sendTurnToTelegram(
        turnIdx,
        actionKey,
        action.target,
        turn?.questionAsked,
        action.summaryText || turn?.text || ""
      );
    }
  }

  async function sendTurnToTelegram(
    turnIdx: number,
    busyId: string,
    target: "ketca" | "baotri" | "slicing",
    questionAsked: string | undefined,
    answerText: string
  ) {
    setActionBusyKey(busyId);
    try {
      const turn = chatHistory[turnIdx];
      const res = await fetch("/api/ai/send-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target,
          question: questionAsked || "",
          answer: answerText,
          formulas: turn?.trace?.formulas || [],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Không gửi được Telegram");
      setActionFeedback((prev) => ({
        ...prev,
        [turnIdx]: {
          type: "ok",
          text: json.message || "Đã gửi báo cáo lên Telegram",
        },
      }));
    } catch (err) {
      setActionFeedback((prev) => ({
        ...prev,
        [turnIdx]: {
          type: "err",
          text: err instanceof Error ? err.message : "Lỗi gửi Telegram",
        },
      }));
    } finally {
      setActionBusyKey(null);
    }
  }

  function openMachineByKey(machineId: string, tenMay: string) {
    const m = machineById.get(machineId) || machineByName.get(tenMay);
    if (m) onSelectMachine(m);
  }

  if (!insights) {
    return (
      <div className="p-6 text-center text-sm text-slate-500">
        Đang tổng hợp dữ liệu phân tích AI xưởng...
      </div>
    );
  }

  const s = insights.summaryStats;

  return (
    <div className="space-y-3 p-3 pb-24">
      {/* Header Summary Card */}
      <section className="rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-violet-900 p-3.5 text-white shadow-md space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/25 text-violet-200">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold">Trợ lý AI Xưởng VinAlpha</div>
              <div className="text-[11px] text-slate-300">
                Số liệu thật 100% • {s.totalRuns} lượt in ({s.goodKg} Kg đạt | {s.errorKg} Kg lỗi)
              </div>
            </div>
          </div>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-2.5 py-1.5 text-[11px] font-bold text-white active:bg-white/25"
            >
              <Settings className="h-3.5 w-3.5" />
              Cài AI Key
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <button
            type="button"
            onClick={() => setSubTab("alerts")}
            className="rounded-xl bg-white/10 p-2 text-left"
          >
            <div className="text-base font-extrabold text-rose-300">
              {insights.chronicMachines.length}
            </div>
            <div className="text-[10px] text-slate-200">Máy cần soi lỗi</div>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("alerts")}
            className="rounded-xl bg-white/10 p-2 text-left"
          >
            <div className="text-base font-extrabold text-amber-300">
              {s.plasticAlertCount}
            </div>
            <div className="text-[10px] text-slate-200">Cảnh báo nhựa</div>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("forecast")}
            className="rounded-xl bg-white/10 p-2 text-left"
          >
            <div className="text-base font-extrabold text-sky-300">
              {insights.deadlineForecasts.length}
            </div>
            <div className="text-[10px] text-slate-200">Dự báo tiến độ</div>
          </button>
        </div>
      </section>

      {/* 4 Sub-tabs */}
      <div className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-200 p-1">
        {[
          { key: "chat" as AiSubTab, label: "Hỏi AI", icon: MessageSquare },
          { key: "alerts" as AiSubTab, label: "Máy ốm & Ca", icon: AlertTriangle },
          { key: "forecast" as AiSubTab, label: "Tiến độ", icon: CalendarClock },
          { key: "dispatch" as AiSubTab, label: "Điều phối", icon: Cpu },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubTab(tab.key)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[10px] font-bold transition ${
                active ? "bg-white text-violet-700 shadow-sm" : "text-slate-600"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: CHRONIC MACHINES + PLASTIC ANOMALIES + SHIFT COMPARISON */}
      {subTab === "alerts" && (
        <div className="space-y-3">
          {/* Shift Quality Comparison */}
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
            <div className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
              So sánh tỷ lệ lỗi theo 3 Ca (Pha 1)
            </div>
            <div className="grid grid-cols-3 gap-2">
              {insights.shiftComparison.map((sh) => {
                const shiftHours =
                  (SHIFT_LABELS[sh.shift as ShiftName] || sh.shift)
                    .match(/\(([^)]+)\)/)?.[1] || "";
                return (
                <div
                  key={sh.shift}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center"
                >
                  <div className="text-xs font-extrabold text-slate-900">{sh.shift}</div>
                  {shiftHours && (
                    <div className="text-[9px] font-semibold text-slate-500">
                      {shiftHours}
                    </div>
                  )}
                  <div
                    className={`mt-1 text-lg font-extrabold ${
                      sh.errorPct >= 25
                        ? "text-red-600"
                        : sh.errorPct >= 15
                        ? "text-amber-600"
                        : "text-emerald-700"
                    }`}
                  >
                    {sh.errorPct}%
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {sh.error}/{sh.total} lỗi
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-600">
                    Đạt {sh.goodKg} • Lỗi {sh.errorKg} Kg
                  </div>
                </div>
                );
              })}
            </div>
          </section>

          {/* Chronic Machines */}
          <section className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
                Máy lỗi lặp lại / cần kiểm tra cơ khí sâu ({insights.chronicMachines.length})
              </span>
            </div>
            {insights.chronicMachines.length === 0 ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center text-xs font-semibold text-emerald-800">
                Tuyệt vời — chưa phát hiện máy nào có tần suất lỗi bất thường.
              </div>
            ) : (
              insights.chronicMachines.map((m) => (
                <div
                  key={m.machineId}
                  className={`rounded-2xl border bg-white p-3.5 shadow-sm space-y-2 ${
                    m.severity === "critical" ? "border-red-200" : "border-amber-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-extrabold text-slate-900">
                          {m.tenMay}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          {m.cum} • {m.status}
                        </span>
                        {m.repeatAfterFix && (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-700">
                            Tái lỗi sau sửa
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs font-semibold text-red-700">
                        Lỗi {m.errorRuns}/{m.totalRuns} lượt ({m.errorRatePct}%) • Hỏng{" "}
                        {m.wastedKg} Kg • Hay gặp: {m.topErrorReason}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openMachineByKey(m.machineId, m.tenMay)}
                      className="shrink-0 rounded-xl bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      Mở máy
                    </button>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-700 space-y-1">
                    <div className="flex items-center gap-1 font-bold text-slate-800">
                      <Wrench className="h-3.5 w-3.5 text-amber-600" />
                      Checklist kiểm tra đề xuất:
                    </div>
                    {m.recommendedChecklist.map((step, idx) => (
                      <div key={idx} className="pl-1">
                        • {step}
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>

          {/* Plastic Anomalies */}
          <section className="space-y-2">
            <div className="px-1 text-xs font-extrabold uppercase tracking-wide text-slate-600">
              Cảnh báo nhựa &amp; hao hụt bất thường ({insights.plasticAnomalies.length})
            </div>
            {insights.plasticAnomalies.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center text-xs text-slate-500">
                Chưa có cảnh báo nhựa nào bất thường.
              </div>
            ) : (
              insights.plasticAnomalies.map((a, idx) => (
                <div
                  key={`${a.duAn}-${a.cumChiTiet}-${idx}`}
                  className={`rounded-2xl border bg-white p-3 shadow-sm ${
                    a.severity === "critical" ? "border-red-200" : "border-amber-200"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                    <Package
                      className={`h-4 w-4 ${
                        a.severity === "critical" ? "text-red-600" : "text-amber-600"
                      }`}
                    />
                    <span>{a.title}</span>
                  </div>
                  <div className="mt-1 text-[11px] font-semibold text-blue-700">
                    {a.duAn} • {a.cumChiTiet}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">{a.detail}</div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* TAB 2: GROUNDED AI CHAT */}
      {subTab === "chat" && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-3 text-[11px] text-violet-900">
            <div className="flex items-center justify-between gap-2 font-bold">
              <span className="flex items-center gap-1.5">
                <Bot className="h-4 w-4 text-violet-700" />
                Hỏi đáp số liệu thật 100% ({chatMode || "Sẵn sàng"})
              </span>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="font-extrabold text-violet-700 underline"
                >
                  Cấu hình Gemini
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                disabled={asking}
                onClick={() => void askQuestion(qp)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] font-semibold text-slate-700 shadow-sm active:bg-slate-50"
              >
                {qp}
              </button>
            ))}
          </div>

          {chatHistory.length > 0 && (
            <div className="space-y-2.5">
              {chatHistory.map((m, idx) => {
                if (m.role === "user") {
                  return (
                    <div
                      key={idx}
                      className="ml-8 rounded-2xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-white whitespace-pre-wrap"
                    >
                      {m.text}
                    </div>
                  );
                }
                const toolSteps = m.trace?.toolSteps || [];
                const formulas = m.trace?.formulas || [];
                const actions = m.trace?.proposedActions || [];
                const isTraceOpen = Boolean(expandedTraces[idx]);
                const fb = actionFeedback[idx];
                return (
                  <div
                    key={idx}
                    className="mr-2 space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
                  >
                    {/* 1. Query Trace Strip */}
                    {toolSteps.length > 0 && (
                      <div className="rounded-xl border border-violet-200 bg-violet-50/70 px-2.5 py-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTraces((prev) => ({
                              ...prev,
                              [idx]: !isTraceOpen,
                            }))
                          }
                          className="flex w-full items-center justify-between gap-2 text-[11px] font-bold text-violet-900"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Database className="h-3.5 w-3.5 text-violet-700" />
                            Đã truy vấn {toolSteps.length} bước dữ liệu thật
                          </span>
                          {isTraceOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {isTraceOpen && (
                          <div className="mt-1.5 space-y-1 border-t border-violet-200/80 pt-1.5 text-[10px] text-violet-950">
                            {toolSteps.map((ts, tIdx) => (
                              <div key={tIdx} className="flex items-start gap-1.5">
                                <span className="font-mono font-bold text-violet-700">
                                  #{tIdx + 1}
                                </span>
                                <span>{ts.summary}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 2. Formula Breakdown Box */}
                    {formulas.length > 0 && (
                      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-2.5 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-sky-950">
                          <Calculator className="h-3.5 w-3.5 text-sky-700" />
                          Công thức &amp; Phép tính AI đã chạy ({formulas.length})
                        </div>
                        <div className="space-y-1.5">
                          {formulas.map((f, fIdx) => (
                            <div
                              key={`${f.name}-${fIdx}`}
                              className="rounded-lg border border-sky-200/80 bg-white px-2.5 py-1.5 text-[11px]"
                            >
                              <div className="font-bold text-slate-800">{f.label}</div>
                              <div className="font-mono text-[10px] text-slate-500">
                                {f.name} = {f.expression}
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] font-extrabold text-sky-800">
                                {f.substituted} ={" "}
                                {f.error ? (
                                  <span className="text-red-600">{f.error}</span>
                                ) : (
                                  <span>
                                    {f.value}
                                    {f.unit ? ` ${f.unit}` : ""}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 3. Formatted Answer Body */}
                    <FormattedAiAnswer text={m.text} />

                    {/* 4. Interactive System Intervention Bar */}
                    {(actions.length > 0 || canManage) && (
                      <div className="space-y-2 border-t border-slate-100 pt-2">
                        <div className="flex flex-wrap gap-1.5">
                          {actions.map((act, aIdx) => {
                            if (
                              (act.type === "allocate_clusters" ||
                                act.type === "send_telegram_report") &&
                              !canManage
                            ) {
                              return null;
                            }
                            const busyId = `act-${idx}-${aIdx}`;
                            const isBusy = actionBusyKey === busyId;
                            return (
                              <button
                                key={busyId}
                                type="button"
                                disabled={Boolean(actionBusyKey)}
                                onClick={() =>
                                  void executeProposedAction(idx, busyId, act)
                                }
                                className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-800 active:bg-indigo-100 disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <ExternalLink className="h-3.5 w-3.5" />
                                )}
                                {act.label}
                              </button>
                            );
                          })}

                          {canManage &&
                            !actions.some((a) => a.type === "send_telegram_report") && (
                              <button
                                type="button"
                                disabled={Boolean(actionBusyKey)}
                                onClick={() =>
                                  void sendTurnToTelegram(
                                    idx,
                                    `tg-${idx}`,
                                    "ketca",
                                    m.questionAsked,
                                    m.text
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 active:bg-emerald-100 disabled:opacity-50"
                              >
                                {actionBusyKey === `tg-${idx}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Send className="h-3.5 w-3.5" />
                                )}
                                Gửi báo cáo này lên Telegram (Kết ca)
                              </button>
                            )}
                        </div>

                        {fb && (
                          <div
                            className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold ${
                              fb.type === "ok"
                                ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border border-red-200 bg-red-50 text-red-700"
                            }`}
                          >
                            {fb.text}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askQuestion(question);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Hỏi AI về máy lỗi, nhựa, tiến độ dự án..."
              className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-900"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-violet-600 px-3.5 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {asking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Hỏi
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: DEADLINE FORECASTS */}
      {subTab === "forecast" && (
        <div className="space-y-2.5">
          <div className="px-1 text-xs font-extrabold uppercase tracking-wide text-slate-600">
            Dự báo tiến độ &amp; nhu cầu nhựa (Pha 3)
          </div>
          {insights.deadlineForecasts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-xs text-slate-500">
              Tất cả dự án đã hoàn thành hoặc chưa có file cần in.
            </div>
          ) : (
            insights.deadlineForecasts.map((f) => {
              const badge =
                f.status === "overdue"
                  ? "bg-red-100 text-red-700"
                  : f.status === "at_risk"
                  ? "bg-amber-100 text-amber-800"
                  : f.status === "on_track"
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-slate-100 text-slate-700";
              const label =
                f.status === "overdue"
                  ? "Quá hạn"
                  : f.status === "at_risk"
                  ? "Nguy cơ trễ"
                  : f.status === "on_track"
                  ? "Đúng tiến độ"
                  : "Chưa gán ngày giao";
              return (
                <div
                  key={f.duAn}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">{f.duAn}</div>
                      <div className="text-[11px] text-slate-500">
                        Xong {f.doneFiles}/{f.totalFiles} file • Còn {f.remainingFiles} file
                        (Đang in {f.printingFiles} | Chờ cắt {f.slicingFiles})
                      </div>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${badge}`}>
                      {label}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-50 p-2 text-center text-[11px]">
                    <div>
                      <div className="font-extrabold text-slate-900">{f.filesPerDay}</div>
                      <div className="text-[10px] text-slate-500">File / ngày</div>
                    </div>
                    <div>
                      <div className="font-extrabold text-blue-700">~{f.estimatedDaysLeft} ngày</div>
                      <div className="text-[10px] text-slate-500">Dự kiến xong</div>
                    </div>
                    <div>
                      <div className="font-extrabold text-teal-700">~{f.estNeedPlasticKg} Kg</div>
                      <div className="text-[10px] text-slate-500">Ước cần nhựa</div>
                    </div>
                  </div>

                  <div className="text-[11px] font-semibold text-slate-700">
                    {f.nearestDeadline && (
                      <span className="mr-2 font-bold text-slate-900">
                        Hạn giao: {f.nearestDeadline} •
                      </span>
                    )}
                    {f.recommendation}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 4: SMART DISPATCH */}
      {subTab === "dispatch" && (
        <div className="space-y-2.5">
          <div className="px-1 text-xs font-extrabold uppercase tracking-wide text-slate-600">
            Gợi ý điều phối máy rảnh &amp; In Đôi 2 đầu phun ({insights.dispatchSuggestions.length})
          </div>
          {insights.dispatchSuggestions.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-xs text-slate-500">
              Không có máy rảnh phù hợp file chờ in ngay lúc này.
            </div>
          ) : (
            insights.dispatchSuggestions.map((d) => (
              <div
                key={d.machineId}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-extrabold text-slate-900">
                        {d.tenMay}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        {d.cum}
                      </span>
                      {d.dualHeadPairCum && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold text-sky-800">
                          <Layers className="h-3 w-3" />
                          In Đôi: +{d.dualHeadPairCum}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs font-bold text-blue-700">
                      {d.duAn} • {d.cumChiTiet} → {d.tenFile}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-700 font-semibold">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {d.priorityReason} ({d.fileStatus})
                    </div>
                    {d.machineRiskWarning && (
                      <div className="mt-1 text-[11px] font-semibold text-amber-700">
                        ⚠️ {d.machineRiskWarning}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openMachineByKey(d.machineId, d.tenMay)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Mở máy
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
