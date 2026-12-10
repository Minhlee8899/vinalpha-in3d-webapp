"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  Printer,
  Search,
  XCircle,
} from "lucide-react";
import type { AllocationRow, ProjectRow } from "@/lib/factory";
import type { PostProcessManagement, PostProcessTeam } from "@/lib/team-rules";
import { DeckThumb, type PhotoItem } from "./ImageWidgets";

interface HauKyProgressViewProps {
  projectFiles: ProjectRow[];
  allocations?: AllocationRow[];
  management?: PostProcessManagement | null;
  readOnly?: boolean;
  onAfterMutate: () => Promise<void>;
}

const EMPTY_TEAM: PostProcessTeam = { id: "", name: "", leadId: "", memberIds: [] };

function progressBadgeClass(status: string) {
  const s = status.trim();
  if (s === "Hoàn thành") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (s === "Đang in") return "bg-blue-50 text-blue-700 border-blue-200";
  if (s === "Chờ Hậu kỳ nhận")
    return "bg-indigo-50 text-indigo-700 border-indigo-200";
  if (s === "Chờ bàn giao") return "bg-orange-50 text-orange-700 border-orange-200";
  if (s === "Chờ Slicing duyệt trả về")
    return "bg-rose-50 text-rose-700 border-rose-200";
  if (s === "Chờ nhập file") return "bg-amber-50 text-amber-800 border-amber-200";
  if (s === "Chờ in lại (Bỏ)") return "bg-red-50 text-red-700 border-red-200";
  if (s === "Chờ cắt" || s === "Đã cắt")
    return "bg-purple-50 text-purple-700 border-purple-200";
  return "bg-sky-50 text-sky-700 border-sky-200";
}

export function HauKyProgressView({
  projectFiles,
  allocations = [],
  management,
  readOnly = false,
  onAfterMutate,
}: HauKyProgressViewProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "PRINTING" | "CHO_HK" | "HOAN_THANH" | "TRA_VE"
  >("ALL");
  const [expandedStatues, setExpandedStatues] = useState<Record<string, boolean>>({});
  const [returnTarget, setReturnTarget] = useState<ProjectRow | null>(null);
  const [returnPa, setReturnPa] = useState<"Bỏ" | "Cắt">("Bỏ");
  const [returnCao, setReturnCao] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "err" | "ok"; text: string } | null>(null);
  const [teamDraft, setTeamDraft] = useState<PostProcessTeam>(EMPTY_TEAM);
  const [assignmentDrafts, setAssignmentDrafts] = useState<Record<string, string>>({});

  async function saveManagement(
    payload:
      | (PostProcessTeam & { action: "save_team" })
      | { action: "assign_statue"; duAn: string; cumChiTiet: string; teamId: string },
    success: string
  ) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/post-process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Lỗi lưu phân công Hậu kỳ");
      }
      await onAfterMutate();
      setMsg({ type: "ok", text: success });
      return true;
    } catch (error) {
      setMsg({ type: "err", text: error instanceof Error ? error.message : "Lỗi lưu phân công Hậu kỳ" });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const allocMap = useMemo(() => {
    const m = new Map<string, AllocationRow>();
    for (const a of allocations) {
      m.set(`${a.duAn} | ${a.cumChiTiet}`, a);
    }
    return m;
  }, [allocations]);

  const statueGroups = useMemo(() => {
    const map = new Map<
      string,
      { duAn: string; cumChiTiet: string; files: ProjectRow[]; realFiles: ProjectRow[] }
    >();
    for (const pf of projectFiles) {
      if (!pf.duAn || !pf.cumChiTiet) continue;
      const key = `${pf.duAn}||${pf.cumChiTiet}`;
      let grp = map.get(key);
      if (!grp) {
        grp = {
          duAn: pf.duAn,
          cumChiTiet: pf.cumChiTiet,
          files: [],
          realFiles: [],
        };
        map.set(key, grp);
      }
      grp.files.push(pf);
      if (pf.tenFile) {
        grp.realFiles.push(pf);
      }
    }

    const q = query.trim().toLowerCase();
    return Array.from(map.values())
      .map((g) => {
        const total = g.realFiles.length;
        const printing = g.realFiles.filter((f) => f.trangThai === "Đang in").length;
        const choHk = g.realFiles.filter(
          (f) => f.trangThai === "Chờ Hậu kỳ nhận"
        ).length;
        const choBg = g.realFiles.filter(
          (f) => f.trangThai === "Chờ bàn giao"
        ).length;
        const ht = g.realFiles.filter((f) => f.trangThai === "Hoàn thành").length;
        const traVe = g.realFiles.filter(
          (f) => f.trangThai === "Chờ Slicing duyệt trả về"
        ).length;
        const pct = total > 0 ? Math.round((ht * 100) / total) : 0;
        const alloc = allocMap.get(`${g.duAn} | ${g.cumChiTiet}`);

        let visibleFiles = g.realFiles;
        if (statusFilter === "PRINTING") {
          visibleFiles = visibleFiles.filter((f) => f.trangThai === "Đang in");
        } else if (statusFilter === "CHO_HK") {
          visibleFiles = visibleFiles.filter(
            (f) => f.trangThai === "Chờ Hậu kỳ nhận"
          );
        } else if (statusFilter === "HOAN_THANH") {
          visibleFiles = visibleFiles.filter((f) => f.trangThai === "Hoàn thành");
        } else if (statusFilter === "TRA_VE") {
          visibleFiles = visibleFiles.filter(
            (f) => f.trangThai === "Chờ Slicing duyệt trả về"
          );
        }
        if (q) {
          const statueMatched = `${g.duAn} ${g.cumChiTiet}`
            .toLowerCase()
            .includes(q);
          if (!statueMatched) {
            visibleFiles = visibleFiles.filter((f) =>
              `${f.tenFile} ${f.trangThai}`.toLowerCase().includes(q)
            );
          }
        }

        return {
          key: `${g.duAn}||${g.cumChiTiet}`,
          duAn: g.duAn,
          cumChiTiet: g.cumChiTiet,
          alloc,
          total,
          printing,
          choHk,
          choBg,
          ht,
          traVe,
          pct,
          isAwaitingFiles: total === 0,
          visibleFiles,
        };
      })
      .filter((g) => {
        if (q) {
          const statueMatched = `${g.duAn} ${g.cumChiTiet}`
            .toLowerCase()
            .includes(q);
          return statueMatched || g.visibleFiles.length > 0;
        }
        if (statusFilter !== "ALL") return g.visibleFiles.length > 0;
        return true;
      })
      .sort((a, b) => {
        const d = a.duAn.localeCompare(b.duAn, "vi");
        if (d !== 0) return d;
        return a.cumChiTiet.localeCompare(b.cumChiTiet, "vi", { numeric: true });
      });
  }, [projectFiles, allocMap, query, statusFilter]);

  const totals = useMemo(() => {
    const real = projectFiles.filter((p) => Boolean(p.tenFile));
    return {
      totalFiles: real.length,
      printing: real.filter((p) => p.trangThai === "Đang in").length,
      choHk: real.filter((p) => p.trangThai === "Chờ Hậu kỳ nhận").length,
      ht: real.filter((p) => p.trangThai === "Hoàn thành").length,
      traVe: real.filter((p) => p.trangThai === "Chờ Slicing duyệt trả về").length,
    };
  }, [projectFiles]);

  async function handleReturnAfterAccept(e: React.FormEvent) {
    e.preventDefault();
    if (!returnTarget) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "hauky_return_after_accept",
          duAn: returnTarget.duAn,
          cumChiTiet: returnTarget.cumChiTiet,
          tenFile: returnTarget.tenFile,
          phuongAnReject: returnPa,
          chieuCaoCat: returnPa === "Cắt" ? Number(returnCao) : 0,
          lyDo: returnReason,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Không gửi được yêu cầu trả về");
      setReturnTarget(null);
      setReturnReason("");
      setReturnCao("");
      setMsg({
        type: "ok",
        text:
          json.message ||
          `Đã gửi yêu cầu trả về "${returnTarget.tenFile}" — chờ Slicing xác nhận`,
      });
      await onAfterMutate();
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Lỗi" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 p-3 pb-28">
      {management && (
        <details className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" open>
          <summary className="cursor-pointer text-sm font-bold text-slate-900">
            Quản lý tổ Hậu kỳ ({management.teams.length})
          </summary>
          <div className="mt-3 space-y-3">
            {management.teams.map((team) => (
              <div key={team.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <div>
                  <div className="font-semibold text-slate-900">{team.name}</div>
                  <div className="text-xs text-slate-600">
                    {management.leads.find((lead) => lead.id === team.leadId)?.name || "Chưa có trưởng nhóm hoạt động"}
                    {" · "}{team.memberIds.length} thành viên
                  </div>
                </div>
                <button type="button" className="px-2 py-1 text-xs font-bold text-indigo-700" onClick={() => setTeamDraft(team)}>
                  Sửa
                </button>
              </div>
            ))}
            <form
              className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"
              onSubmit={async (event) => {
                event.preventDefault();
                if (await saveManagement({ action: "save_team", ...teamDraft }, `Đã lưu tổ ${teamDraft.name.trim()}`)) {
                  setTeamDraft(EMPTY_TEAM);
                }
              }}
            >
              <label className="text-xs font-semibold text-slate-700">
                Tên tổ
                <input
                  required
                  maxLength={100}
                  value={teamDraft.name}
                  onChange={(event) => setTeamDraft({ ...teamDraft, name: event.target.value })}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Trưởng nhóm
                <select
                  value={teamDraft.leadId}
                  onChange={(event) => setTeamDraft({ ...teamDraft, leadId: event.target.value })}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Chưa chọn trưởng nhóm</option>
                  {teamDraft.leadId && !management.leads.some((lead) => lead.id === teamDraft.leadId) && (
                    <option value={teamDraft.leadId} disabled>Trưởng nhóm cũ đã ngừng hoạt động</option>
                  )}
                  {management.leads.map((lead) => (
                    <option key={lead.id} value={lead.id}>{lead.name} ({lead.id})</option>
                  ))}
                </select>
              </label>
              <button type="submit" disabled={busy || !teamDraft.name.trim()} className="rounded-xl bg-indigo-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">
                {teamDraft.id ? "Lưu tổ" : "Thêm tổ"}
              </button>
              {teamDraft.id && (
                <button type="button" className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-600" onClick={() => setTeamDraft(EMPTY_TEAM)}>
                  Hủy sửa
                </button>
              )}
              <fieldset className="rounded-xl border border-slate-200 p-2 sm:col-span-full">
                <legend className="px-1 text-xs font-semibold text-slate-700">
                  Thành viên Hậu kỳ ({teamDraft.memberIds.length} đã chọn)
                </legend>
                {management.members.length === 0 && (
                  <p className="px-1 py-1 text-xs text-slate-600">
                    Chưa có tài khoản Nhân viên Hậu kỳ đang hoạt động.
                  </p>
                )}
                <div className="grid max-h-48 gap-1 overflow-y-auto sm:grid-cols-2">
                  {[
                    ...management.members,
                    ...teamDraft.memberIds
                      .filter((id) => !management.members.some((member) => member.id === id))
                      .map((id) => ({ id, name: "Tài khoản chưa hoạt động" })),
                  ].map((member) => (
                    <label key={member.id} className="flex min-h-9 items-center gap-2 rounded-lg px-2 text-xs text-slate-700 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={teamDraft.memberIds.includes(member.id)}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setTeamDraft((draft) => ({
                            ...draft,
                            memberIds: checked
                              ? [...draft.memberIds, member.id]
                              : draft.memberIds.filter((id) => id !== member.id),
                          }));
                        }}
                        className="size-4 accent-indigo-700"
                      />
                      {member.name} ({member.id})
                    </label>
                  ))}
                </div>
              </fieldset>
            </form>
            {management.leads.length === 0 && (
              <p className="text-xs text-slate-600">
                Chưa có tài khoản Trưởng nhóm Hậu kỳ đang hoạt động. Tạo hoặc duyệt tài khoản trong mục Nhân viên.
              </p>
            )}
          </div>
        </details>
      )}
      {/* KPI Tổng quan các tượng được phân */}
      <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm text-center">
        <button
          type="button"
          onClick={() => setStatusFilter("ALL")}
          className={`rounded-xl p-2 ${
            statusFilter === "ALL" ? "bg-slate-900 text-white" : "bg-slate-50 text-slate-800"
          }`}
        >
          <div className="text-base font-extrabold">{statueGroups.length}</div>
          <div className="text-[10px] font-bold">{management ? "Tất cả tượng" : "Tượng phụ trách"}</div>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter("PRINTING")}
          className={`rounded-xl p-2 ${
            statusFilter === "PRINTING"
              ? "bg-blue-600 text-white"
              : "bg-blue-50 text-blue-800"
          }`}
        >
          <div className="text-base font-extrabold">{totals.printing}</div>
          <div className="text-[10px] font-bold">File đang in</div>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter("CHO_HK")}
          className={`rounded-xl p-2 ${
            statusFilter === "CHO_HK"
              ? "bg-indigo-600 text-white"
              : "bg-indigo-50 text-indigo-800"
          }`}
        >
          <div className="text-base font-extrabold">{totals.choHk}</div>
          <div className="text-[10px] font-bold">Chờ HK nhận</div>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter("HOAN_THANH")}
          className={`rounded-xl p-2 ${
            statusFilter === "HOAN_THANH"
              ? "bg-emerald-600 text-white"
              : "bg-emerald-50 text-emerald-800"
          }`}
        >
          <div className="text-base font-extrabold">{totals.ht}</div>
          <div className="text-[10px] font-bold">Đã hoàn thành</div>
        </button>
      </div>

      {/* Tìm kiếm */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo tên tượng hoặc tên file..."
          className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none"
        />
      </div>

      {msg && (
        <div
          className={`rounded-xl px-3 py-2 text-sm font-medium ${
            msg.type === "err"
              ? "bg-red-50 text-red-700"
              : "bg-emerald-50 text-emerald-700"
          }`}
        >
          {msg.text}
        </div>
      )}

      {statueGroups.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Chưa có tượng nào được phân cho Đội Hậu kỳ của bạn hoặc không khớp bộ lọc.
        </div>
      ) : (
        <div className="space-y-2.5">
          {statueGroups.map((g) => {
            const currentTeam = g.alloc?.hauKyTeamId || (g.alloc?.hauKyMaNv ? "legacy" : "");
            const selectedTeam = assignmentDrafts[g.key] ?? currentTeam;
            const isExpanded =
              Boolean(expandedStatues[g.key]) ||
              Boolean(query.trim()) ||
              statusFilter !== "ALL";
            return (
              <div
                key={g.key}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedStatues((prev) => ({
                      ...prev,
                      [g.key]: !prev[g.key],
                    }))
                  }
                  className="w-full p-3.5 text-left active:bg-slate-50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-blue-700">
                        <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{g.duAn}</span>
                      </div>
                      <div className="mt-0.5 text-sm font-extrabold text-slate-900">
                        {g.cumChiTiet}
                      </div>
                      {g.alloc?.slicerTenNv && (
                        <div className="mt-0.5 text-[11px] text-purple-700 font-semibold">
                          KS Slicing: {g.alloc.slicerTenNv}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800">
                        {g.ht}/{g.total} ({g.pct}%)
                      </span>
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      )}
                    </div>
                  </div>

                  {/* Thanh tiến độ */}
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${g.pct}%` }}
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-bold">
                    {g.printing > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-blue-800">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-600" />
                        {g.printing} đang in
                      </span>
                    )}
                    {g.choBg > 0 && (
                      <span className="rounded-full bg-orange-50 border border-orange-200 px-2 py-0.5 text-orange-800">
                        {g.choBg} In xong (chờ giao HK)
                      </span>
                    )}
                    {g.choHk > 0 && (
                      <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-indigo-800">
                        {g.choHk} chờ HK nhận
                      </span>
                    )}
                    {g.traVe > 0 && (
                      <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-rose-800">
                        {g.traVe} chờ Slicing duyệt trả
                      </span>
                    )}
                    {g.isAwaitingFiles && (
                      <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-amber-800">
                        Đang chờ Slicing lên file
                      </span>
                    )}
                  </div>
                </button>

                {management && (
                  <form
                    className="flex items-end gap-2 border-t border-slate-100 px-3.5 py-2.5"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      if (selectedTeam === currentTeam || selectedTeam === "legacy") return;
                      const saved = await saveManagement({
                        action: "assign_statue",
                        duAn: g.duAn,
                        cumChiTiet: g.cumChiTiet,
                        teamId: selectedTeam,
                      }, `Đã lưu phân công cho ${g.cumChiTiet}`);
                      if (saved) setAssignmentDrafts((drafts) => {
                        const next = { ...drafts };
                        delete next[g.key];
                        return next;
                      });
                    }}
                  >
                    <label className="min-w-0 flex-1 text-xs font-semibold text-slate-700">
                      Tổ Hậu kỳ
                      <select
                        value={selectedTeam}
                        onChange={(event) => setAssignmentDrafts((drafts) => ({ ...drafts, [g.key]: event.target.value }))}
                        className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-sm"
                      >
                        <option value="">Chưa giao tổ</option>
                        {currentTeam === "legacy" && <option value="legacy" disabled>{g.alloc?.hauKyTenNv} · giao trực tiếp</option>}
                        {management.teams.map((team) => {
                          const lead = management.leads.find((item) => item.id === team.leadId);
                          return <option key={team.id} value={team.id} disabled={!lead}>{team.name} · {lead?.name || "Chưa có trưởng nhóm hoạt động"}</option>;
                        })}
                      </select>
                    </label>
                    <button type="submit" disabled={busy || selectedTeam === currentTeam || selectedTeam === "legacy"} className="rounded-xl bg-indigo-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
                      Lưu phân công
                    </button>
                  </form>
                )}

                {isExpanded && (
                  <div className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/50">
                    {g.visibleFiles.length === 0 ? (
                      <div className="px-3.5 py-3 text-xs text-slate-500">
                        Không có file phù hợp trong tượng này.
                      </div>
                    ) : (
                      g.visibleFiles.map((f) => {
                        const photos: PhotoItem[] = f.photos || [
                          { url: f.anhMau || "", label: "Ảnh mẫu", stage: "done" },
                        ];
                        const validPhotos = photos.filter((p) => p.url);
                        const isPrinting = f.trangThai === "Đang in";
                        const isDone = f.trangThai === "Hoàn thành";
                        return (
                          <div
                            key={f.rowNum}
                            className="flex items-start justify-between gap-2.5 px-3.5 py-2.5"
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-2.5">
                              {validPhotos.length > 0 && (
                                <DeckThumb items={validPhotos} />
                              )}
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="break-words text-xs font-extrabold text-slate-900">
                                    {f.tenFile}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${progressBadgeClass(
                                      f.trangThai
                                    )}`}
                                  >
                                    {isPrinting && (
                                      <Printer className="h-3 w-3 animate-pulse" />
                                    )}
                                    {isDone && <CheckCircle2 className="h-3 w-3" />}
                                    {f.trangThai}
                                  </span>
                                </div>
                                {f.ngayGiaoHang && (
                                  <div className="text-[11px] text-slate-500">
                                    Hạn giao: <b>{f.ngayGiaoHang}</b>
                                  </div>
                                )}
                                {f.ghiChu && (
                                  <div className="text-[11px] text-slate-600">
                                    {f.ghiChu}
                                  </div>
                                )}
                              </div>
                            </div>

                            {isDone && !readOnly && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setReturnTarget(f)}
                                className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-700 active:bg-red-100"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Báo lỗi trả
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Báo lỗi trả về sau khi đã nhận */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center">
          <form
            onSubmit={handleReturnAfterAccept}
            className="w-full max-w-md space-y-3 rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl"
          >
            <div>
              <div className="text-xs font-extrabold text-rose-700">
                {returnTarget.duAn} • {returnTarget.cumChiTiet}
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                Báo lỗi trả về (Chờ Slicing duyệt): {returnTarget.tenFile}
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["Bỏ", "Cắt"] as const).map((pa) => (
                <button
                  key={pa}
                  type="button"
                  onClick={() => setReturnPa(pa)}
                  className={`rounded-xl border py-2 text-xs font-bold ${
                    returnPa === pa
                      ? "border-red-600 bg-red-50 text-red-700"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  {pa === "Bỏ" ? "Bỏ (In lại từ đầu)" : "Cắt (In nối phần B)"}
                </button>
              ))}
            </div>
            {returnPa === "Cắt" && (
              <input
                type="number"
                step="0.1"
                min="1"
                required
                value={returnCao}
                onChange={(e) => setReturnCao(e.target.value)}
                placeholder="Chiều cao đã in được (mm) *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900"
              />
            )}
            <input
              type="text"
              required
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Lý do lỗi cần trả về (VD: Nứt vỡ, cong vênh, sai khớp...)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-xl bg-red-600 py-2 text-sm font-bold text-white disabled:opacity-60"
              >
                {busy ? "Đang gửi..." : "Gửi Slicing duyệt trả về"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
