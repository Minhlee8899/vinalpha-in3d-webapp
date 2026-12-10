"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  FolderKanban,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import type {
  AllocationRow,
  ClusterPlasticBalance,
  ProjectRow,
} from "@/lib/factory";
import { SEARCH_PAGE_SIZE, type FactorySearch, type SearchProjectSummary } from "@/lib/factory-search";
import type { DashboardStats } from "./DashboardTab";
import {
  resolveStatueSummary,
  StatueSummaryPanel,
} from "./StatueSummaryCard";
import {
  canSlicerModifyStatueFiles,
  type TeamInfo,
  type UserTeamContext,
} from "@/lib/team-rules";
import { formatSliceWeight } from "@/lib/slice-weights";
import type { MaterialItem } from "./AdminTab";
import { AddProjectFilesModal } from "./AddProjectFilesModal";
import { DeckThumb, PhotoStrip, type PhotoItem } from "./ImageWidgets";

interface SearchTabProps {
  request: FactorySearch;
  onRequest: (request: FactorySearch) => void;
  loading: boolean;
  loadFailed: boolean;
  projects: SearchProjectSummary[];
  files: ProjectRow[];
  clusters: string[];
  total: number;
  page: number;
  projectFiles: ProjectRow[];
  projectNames: string[];
  materials?: MaterialItem[];
  allocations?: AllocationRow[];
  teams?: TeamInfo[];
  slicerAccounts?: Array<{ maNv: string; tenNv: string }>;
  hauKyAccounts?: Array<{ maNv: string; tenNv: string }>;
  teamContext?: UserTeamContext | null;
  stats?: DashboardStats | null;
  clusterPlasticBalances?: ClusterPlasticBalance[];
  isBoss?: boolean;
  canManage: boolean;
  canSlice: boolean;
  onSelectStatue?: (target: { duAn: string; cumChiTiet: string }) => void;
  onTriggerReprint: (prefill: {
    duAn: string;
    cumChiTiet: string;
    tenFile: string;
  }) => void;
  onAfterMutate: () => Promise<void>;
}

const STATUS_ORDER = [
  "Đang in",
  "Chờ bàn giao",
  "Hoàn thành",
  "Chờ in",
  "Chờ nhập file",
  "Chờ in lại (Bỏ)",
  "Chờ cắt",
  "Đã cắt",
  "Đã in xong (chờ mảnh khác)",
];

function badgeClass(status: string) {
  const s = status.trim();
  if (s === "Hoàn thành") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (s === "Đang in") return "bg-blue-50 text-blue-700 border-blue-200";
  if (s === "Chờ bàn giao") return "bg-orange-50 text-orange-700 border-orange-200";
  if (s === "Chờ nhập file") return "bg-amber-50 text-amber-800 border-amber-200";
  if (s === "Chờ in lại (Bỏ)") return "bg-red-50 text-red-700 border-red-200";
  if (s === "Chờ cắt" || s === "Đã cắt")
    return "bg-purple-50 text-purple-700 border-purple-200";
  return "bg-sky-50 text-sky-700 border-sky-200";
}

function statusDotClass(status: string) {
  const s = status.trim();
  if (s === "Hoàn thành") return "bg-emerald-500";
  if (s === "Đang in") return "bg-blue-500";
  if (s === "Chờ bàn giao") return "bg-orange-500";
  if (s === "Chờ nhập file") return "bg-amber-500";
  if (s === "Chờ in lại (Bỏ)") return "bg-red-500";
  if (s === "Chờ cắt" || s === "Đã cắt") return "bg-purple-500";
  return "bg-sky-500";
}

export function SearchTab({
  request,
  onRequest,
  loading,
  loadFailed,
  projects: projectSummaries,
  files,
  clusters: projectCums,
  total,
  page,
  projectFiles,
  projectNames,
  materials,
  allocations,
  teams = [],
  slicerAccounts = [],
  hauKyAccounts = [],
  teamContext = null,
  stats = null,
  clusterPlasticBalances = [],
  isBoss = false,
  canManage,
  canSlice,
  onSelectStatue,
  onTriggerReprint,
  onAfterMutate,
}: SearchTabProps) {
  const selectedProject = request.project || null;
  const selectedStatus = request.status || null;
  const cumFilter = request.cluster || "ALL";
  const [query, setQuery] = useState(request.term || "");
  const [prefillTarget, setPrefillTarget] = useState<{
    duAn?: string;
    cum?: string;
  } | null>(null);
  const [expandedPhotos, setExpandedPhotos] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  function submitSearch() {
    const term = query.trim();
    onRequest({ ...request, term: term || undefined, catalog: false, page: 1 });
  }

  const projectScopedFiles = useMemo(
    () => cumFilter === "ALL" ? files : files.filter((file) => file.cumChiTiet === cumFilter),
    [files, cumFilter]
  );

  // Level 2: Status groups inside selectedProject
  const statusGroups = useMemo(() => {
    if (!selectedProject) return [];
    const counts = new Map<string, { count: number; photoCount: number }>();
    for (const f of projectScopedFiles) {
      const st = f.trangThai || "Chưa rõ";
      const cur = counts.get(st) || { count: 0, photoCount: 0 };
      const hasPhoto = Boolean(
        (f.photos && f.photos.length > 0) || f.anhMau || f.anhBienBan || f.anhFileCat
      );
      counts.set(st, {
        count: cur.count + 1,
        photoCount: cur.photoCount + (hasPhoto ? 1 : 0),
      });
    }
    const keys = Array.from(counts.keys()).sort((a, b) => {
      const ia = STATUS_ORDER.indexOf(a);
      const ib = STATUS_ORDER.indexOf(b);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return a.localeCompare(b, "vi");
    });
    return keys.map((status) => ({
      status,
      count: counts.get(status)?.count || 0,
      photoCount: counts.get(status)?.photoCount || 0,
    }));
  }, [selectedProject, projectScopedFiles]);

  const showFileList = Boolean(request.term || (selectedProject && selectedStatus));
  const pageCount = Math.max(1, Math.ceil(total / SEARCH_PAGE_SIZE));

  return (
    <div className="space-y-3 p-3 pb-24">
      {/* Header + Breadcrumb + Search */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            {selectedProject ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  onRequest(selectedStatus || request.term
                    ? { project: request.project, cluster: request.cluster }
                    : { catalog: true });
                }}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-700"
              >
                <ArrowLeft className="h-4 w-4" />
                {(selectedStatus !== null || request.term)
                  ? `Quay lại ${selectedProject}`
                  : "Tất cả Dự án"}
              </button>
            ) : (
              <h2 className="text-sm font-extrabold text-slate-900">
                Tra cứu theo Dự án
              </h2>
            )}
            <p className="truncate text-[11px] text-slate-500">
              {selectedProject
                ? selectedStatus
                  ? `${selectedProject} → ${
                      selectedStatus === "ALL" ? "Tất cả trạng thái" : selectedStatus
                    }`
                  : `${selectedProject} • Chọn Trạng thái để xem chi tiết file & ảnh`
                : "Nhập tên file hoặc duyệt theo dự án"}
            </p>
          </div>

          {(isBoss || canSlice) && (
            <button
              type="button"
              onClick={() => onRequest({ ...request, edit: true })}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white shadow-sm active:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              {isBoss ? "Thêm Dự án / File" : "Điền File in"}
            </button>
          )}
        </div>

        <form className="flex flex-wrap gap-2" onSubmit={(event) => {
          event.preventDefault();
          submitSearch();
        }}>
          <div className="relative min-w-[160px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              aria-label="Từ khóa tra cứu"
              maxLength={200}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                selectedProject
                  ? `Tìm file trong ${selectedProject}...`
                  : "Tìm nhanh tên file, cụm hoặc máy in..."
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>
          {selectedProject && projectCums.length > 1 && (
            <select
              value={cumFilter}
              onChange={(e) => onRequest({ ...request, cluster: e.target.value === "ALL" ? undefined : e.target.value, page: 1 })}
              className="max-w-[130px] rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">Mọi Cụm</option>
              {projectCums.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          <button type="submit" className="rounded-xl bg-blue-600 px-3 text-xs font-bold text-white">
            Tìm
          </button>
        </form>
        {!selectedProject && (
          <button type="button" onClick={() => {
            setQuery("");
            onRequest({ catalog: true });
          }} className="text-xs font-bold text-blue-700">
            Duyệt theo dự án
          </button>
        )}
      </div>

      {loading && !loadFailed && <p role="status" className="p-4 text-center text-sm text-slate-500">Đang tải dữ liệu tra cứu…</p>}

      {msg && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            msg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* LEVEL 1: Danh sách Dự án */}
      {!loading && request.catalog && !selectedProject && !request.term && (
        <div className="space-y-2.5">
          {projectSummaries.map((proj) => (
            <button
              key={proj.duAn}
              type="button"
              onClick={() => {
                setQuery("");
                onRequest({ project: proj.duAn });
              }}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm active:scale-[0.99]"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2">
                  <FolderKanban className="h-4 w-4 shrink-0 text-blue-600" />
                  <span className="truncate text-sm font-extrabold text-slate-900">
                    {proj.duAn}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  <b className="text-slate-800">{proj.total}</b> file •{" "}
                  <b className="text-slate-800">{proj.clusterCount}</b> cụm • HT:{" "}
                  <b className="text-emerald-700">
                    {proj.ht} ({proj.pctHt}%)
                  </b>
                  {proj.photosCount > 0 ? ` • ${proj.photosCount} file có ảnh` : ""}
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    style={{ width: `${proj.pctHt}%` }}
                    className="h-full bg-emerald-500"
                  />
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
            </button>
          ))}
        </div>
      )}

      {/* LEVEL 2: Nhóm Trạng thái trong Dự án đã chọn */}
      {!loading && selectedProject && selectedStatus === null && !request.term && (
        <div className="space-y-2">
          {projectCums.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm space-y-2">
              <div className="text-[11px] font-bold text-slate-600">
                Chọn nhanh theo Tượng (bấm vào tượng để xem tổng hợp &amp; lọc file):
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => onRequest({ ...request, cluster: undefined, page: 1 })}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    cumFilter === "ALL"
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  Tất cả tượng
                </button>
                {projectCums.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onRequest({ ...request, cluster: c, page: 1 })}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      cumFilter === c
                        ? "bg-indigo-600 text-white"
                        : "border border-indigo-200 bg-indigo-50 text-indigo-800"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              {cumFilter !== "ALL" && (
                <StatueSummaryPanel
                  compact
                  statue={resolveStatueSummary({
                    stats,
                    duAn: selectedProject,
                    cumChiTiet: cumFilter,
                    projectFiles: files,
                    clusterPlasticBalances,
                  })}
                />
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => onRequest({ ...request, status: "ALL", page: 1 })}
            className="flex w-full items-center justify-between rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-left shadow-sm active:bg-blue-100"
          >
            <div>
              <div className="text-sm font-extrabold text-blue-900">
                Tất cả file của dự án
              </div>
              <div className="text-xs text-blue-700">
                {projectScopedFiles.length} file
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-blue-600" />
          </button>

          {statusGroups.map((g) => (
            <button
              key={g.status}
              type="button"
              onClick={() => onRequest({ ...request, status: g.status, page: 1 })}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-left shadow-sm active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <span
                  className={`h-3 w-3 rounded-full ${statusDotClass(g.status)}`}
                />
                <div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {g.status}
                  </div>
                  <div className="text-xs text-slate-500">
                    {g.count} file{g.photoCount > 0 ? ` • ${g.photoCount} có ảnh` : ""}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${badgeClass(
                    g.status
                  )}`}
                >
                  {g.count}
                </span>
                <ChevronRight className="h-5 w-5 text-slate-400" />
              </div>
            </button>
          ))}
        </div>
      )}

      {/* LEVEL 3: Danh sách File + Ảnh */}
      {!loading && showFileList && (
        <>
          <div className="flex items-center justify-between px-1 text-xs text-slate-500">
            <span>
              <strong className="text-slate-900">{total}</strong> file
              {pageCount > 1 ? ` • Trang ${page}/${pageCount}` : ""}
            </span>
          </div>

          <div className="space-y-2">
            {files.map((item) => {
              const isCompleted = item.trangThai.trim() === "Hoàn thành";
              const filePhotos: PhotoItem[] =
                item.photos && item.photos.length > 0
                  ? item.photos
                  : [
                      { url: item.anhMau || "", label: "Ảnh mẫu", stage: "done" },
                      { url: item.anhBienBan || "", label: "Biên bản", stage: "done" },
                      { url: item.anhFileCat || "", label: "Ảnh cắt", stage: "cut" },
                    ];
              const validPhotos = filePhotos.filter((x) => x.url);
              const photoKey = JSON.stringify([item.rowNum, item.duAn, item.tenFile]);
              const photosOpen = expandedPhotos === photoKey;
              return (
                <div
                  key={`${item.rowNum}-${item.tenFile}`}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        {onSelectStatue && item.duAn && item.cumChiTiet ? (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectStatue({
                                duAn: item.duAn,
                                cumChiTiet: item.cumChiTiet,
                              })
                            }
                            className="min-w-0 truncate text-left text-xs font-bold text-blue-700 underline decoration-blue-200 underline-offset-2"
                          >
                            {item.duAn} • {item.cumChiTiet}
                          </button>
                        ) : (
                          <div className="min-w-0 truncate text-xs font-bold text-blue-700">
                            {item.duAn || "Chưa rõ dự án"} • {item.cumChiTiet || "Chung"}
                          </div>
                        )}
                        <div className="flex shrink-0 flex-col items-end">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeClass(
                              item.trangThai
                            )}`}
                          >
                            {item.trangThai || "Chưa rõ"}
                          </span>
                          {item.trangThai.trim() === "Đang in" &&
                            (item.nvDangIn || item.batDauInLuc) && (
                              <div className="mt-0.5 text-right leading-tight">
                                {item.nvDangIn && (
                                  <div className="max-w-[140px] truncate text-[10px] font-bold text-blue-700">
                                    {item.nvDangIn}
                                  </div>
                                )}
                                {item.batDauInLuc && (
                                  <div className="text-[10px] font-semibold text-slate-500">
                                    {item.batDauInLuc}
                                  </div>
                                )}
                              </div>
                            )}
                        </div>
                      </div>
                      <div className="break-words text-sm font-extrabold text-slate-900">
                        {item.tenFile || (
                          <span className="text-amber-700">
                            Chưa có file in (Chờ Kỹ sư Slicing điền tên file)
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <div className="truncate">
                          Máy:{" "}
                          <span className="font-semibold text-slate-800">
                            {item.mayIn || "—"}
                          </span>
                        </div>
                        <div className="truncate">
                          Cắt:{" "}
                          <span className="font-semibold text-slate-800">
                            {item.nvCat || "—"}
                          </span>
                        </div>
                        {item.ngayGiaoHang && (
                          <div className="truncate">
                            Giao:{" "}
                            <span className="font-semibold text-slate-800">
                              {item.ngayGiaoHang}
                            </span>
                          </div>
                        )}
                        {item.chieuCaoCat && (
                          <div className="truncate">
                            Cao:{" "}
                            <span className="font-semibold text-slate-800">
                              {item.chieuCaoCat}mm
                            </span>
                          </div>
                        )}
                        {item.klSliceGram && item.klSliceGram > 0 ? (
                          <div className="truncate">
                            KL slice:{" "}
                            <span className="font-semibold text-indigo-700">
                              {formatSliceWeight(item.klSliceGram)}
                            </span>
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {validPhotos.length > 0 && !photosOpen && (
                      <button type="button" className="shrink-0 text-xs font-bold text-blue-700"
                        onClick={() => setExpandedPhotos(photoKey)}>
                        Xem ảnh ({validPhotos.length})
                      </button>
                    )}
                    {photosOpen && validPhotos.length > 0 && <DeckThumb items={validPhotos} />}
                  </div>

                  {item.ghiChu && (
                    <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                      Ghi chú: {item.ghiChu}
                    </div>
                  )}

                  {photosOpen && validPhotos.length > 1 && <PhotoStrip items={validPhotos} />}

                  {!item.tenFile &&
                    (isBoss ||
                      (canSlice &&
                        (!teamContext ||
                          canSlicerModifyStatueFiles(
                            teamContext,
                            allocations?.find(
                              (a) =>
                                a.duAn.trim().toLowerCase() ===
                                  item.duAn.trim().toLowerCase() &&
                                a.cumChiTiet.trim().toLowerCase() ===
                                  item.cumChiTiet.trim().toLowerCase()
                            )
                          ).ok))) && (
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setPrefillTarget({
                            duAn: item.duAn,
                            cum: item.cumChiTiet || undefined,
                          });
                          onRequest({ ...request, edit: true });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm active:bg-amber-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Điền danh sách file in
                      </button>
                    </div>
                  )}

                  {isCompleted && canManage && (
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onTriggerReprint({
                            duAn: item.duAn,
                            cumChiTiet: item.cumChiTiet,
                            tenFile: item.tenFile,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 active:bg-sky-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        In bù (Sau BG)
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {files.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
                <Sparkles className="mx-auto mb-2 h-6 w-6 text-slate-400" />
                Không tìm thấy file nào khớp điều kiện lọc.
              </div>
            )}
          </div>
          {pageCount > 1 && (
            <div className="flex justify-between gap-2">
              <button type="button" disabled={page <= 1}
                onClick={() => onRequest({ ...request, page: page - 1 })}
                className="rounded-xl border bg-white px-3 py-2 text-xs font-bold disabled:opacity-40">
                Trang trước
              </button>
              <button type="button" disabled={page >= pageCount}
                onClick={() => onRequest({ ...request, page: page + 1 })}
                className="rounded-xl border bg-white px-3 py-2 text-xs font-bold disabled:opacity-40">
                Trang sau
              </button>
            </div>
          )}
        </>
      )}

      {/* Modal thêm file hàng loạt */}
      <AddProjectFilesModal
        open={Boolean(request.edit && !loading && (isBoss || canSlice))}
        projectFiles={projectFiles}
        projectNames={projectNames}
        materials={materials}
        allocations={allocations}
        teams={teams}
        slicerAccounts={slicerAccounts}
        hauKyAccounts={hauKyAccounts}
        teamContext={teamContext}
        isBoss={isBoss}
        canManage={canManage}
        defaultDuAn={prefillTarget?.duAn ?? (selectedProject || undefined)}
        defaultCum={
          prefillTarget?.cum ?? (cumFilter !== "ALL" ? cumFilter : undefined)
        }
        onClose={() => {
          onRequest({ ...request, edit: false });
          setPrefillTarget(null);
        }}
        onSuccess={async (text) => {
          setMsg({ type: "ok", text });
          await onAfterMutate();
        }}
      />
    </div>
  );
}
