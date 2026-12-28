"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckSquare,
  Cpu,
  FolderKanban,
  LayoutDashboard,
  Menu,
  QrCode,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { AuthGate, type AuthUser } from "@/components/AuthGate";
import { matchMachineByQrCode } from "@/lib/constants";
import { AppDrawerMenu, type AppViewRoute } from "@/components/AppDrawerMenu";
import { QrScannerModal } from "@/components/QrScannerModal";
import { DashboardTab, type DashboardStats } from "@/components/DashboardTab";
import { forgetPhotoDrafts, ResumeMachineDraft } from "@/components/usePhotoDraft";
import { MachinesTab, MachineActionDrawer } from "@/components/MachinesTab";
import {
  HandoverTab,
  type CompletedFile,
  type HandoverItem,
  type ReprintItem,
  type SliceItem,
} from "@/components/HandoverTab";
import type { FactorySearch, SearchProjectSummary } from "@/lib/factory-search";
import { FACTORY_PARTS, FACTORY_PARTS_HEADER, FACTORY_REUSE_HEADER } from "@/lib/factory-parts";
import { ProjectsManagerView } from "@/components/ProjectsManagerView";
import { HauKyProgressView } from "@/components/HauKyProgressView";
import { StatueSummaryModal } from "@/components/StatueSummaryCard";
import { isPostProcessHeadRole, isPostProcessLeadRole, isPostProcessMemberRole, type PostProcessManagement } from "@/lib/team-rules";
import { FloorMapView } from "@/components/FloorMapView";
import type { ReportSubTab } from "@/components/ReportsView";
import { AiHubView } from "@/components/AiHubView";
import type { FactoryAiInsights } from "@/lib/ai-analytics";
import {
  AdminTab,
  type AdminSubTab,
  type InventoryTx,
  type MaterialItem,
  type UnactivatedStaffItem,
  type WebAccountItem,
} from "@/components/AdminTab";
import type {
  AllocationRow,
  ClusterPlasticBalance,
  ClusterTab,
  DailyPlasticDay,
  DailyReportDay,
  MachineErrorRow,
  MachineInfo,
  PrintOptionsTree,
  ProjectPlasticPool,
  ProjectRow,
} from "@/lib/factory";
import type { TeamInfo, UserTeamContext } from "@/lib/team-rules";

const SearchTab = dynamic(() => import("@/components/SearchTab").then((module) => module.SearchTab));
const ReportsView = dynamic(() => import("@/components/ReportsView").then((module) => module.ReportsView));
const EMPTY_SEARCH: FactorySearch = {};

interface FactoryBootstrap {
  user: AuthUser;
  permissions: {
    canManage: boolean;
    canTech: boolean;
    canSlice: boolean;
    isBoss: boolean;
    canCreateOrEditProject?: boolean;
    canFillProjectFiles?: boolean;
    canConfirmHauKy?: boolean;
  };
  stats: DashboardStats;
  machines?: MachineInfo[];
  printOptionsByCluster?: Record<ClusterTab, PrintOptionsTree>;
  handoverItems?: HandoverItem[];
  receivedHandoverItems?: HandoverItem[];
  reprintRequests?: ReprintItem[];
  completedFiles?: CompletedFile[];
  slicingItems?: SliceItem[];
  errorItems?: MachineErrorRow[];
  materials?: MaterialItem[];
  transactions?: InventoryTx[];
  projectNames?: string[];
  machineNames?: string[];
  accounts?: WebAccountItem[];
  teams?: TeamInfo[];
  postProcessManagement?: PostProcessManagement | null;
  teamContext?: UserTeamContext;
  unactivatedStaff?: UnactivatedStaffItem[];
  roles?: string[];
  allocations?: AllocationRow[];
  projectFiles?: ProjectRow[];
  searchFiles?: ProjectRow[];
  searchProjects?: SearchProjectSummary[];
  searchClusters?: string[];
  searchTotal?: number;
  searchPage?: number;
  dailyReports?: DailyReportDay[];
  dailyPlasticDays?: DailyPlasticDay[];
  clusterPlasticBalances?: ClusterPlasticBalance[];
  projectPlasticPools?: ProjectPlasticPool[];
  aiInsights?: FactoryAiInsights;
  aiAlertsEnabled?: boolean;
  fetchedAt: string;
  canManagePostProcess?: boolean;
  counts: {
    handover: number;
    hauKyWaiting: number;
    pendingAccounts: number;
    slicing: number;
    unallocated: number;
    aiAlerts: number;
  };
}

interface FactorySnapshot {
  query: string;
  data: FactoryBootstrap;
  etag: string;
  parts: string;
}

const CACHE_KEY = "vinalpha_factory_view_v13";

const ROUTE_TITLES: Record<AppViewRoute, string> = {
  dashboard: "Dashboard",
  ai: "Trợ lý AI Xưởng",
  clusters: "Chọn Cụm",
  handover: "Bàn giao",
  reprint: "In bù Sau BG",
  slicing: "File cần cắt",
  errors: "Máy lỗi",
  maintenance: "Bảo trì / Bảo dưỡng",
  search: "Tra cứu",
  projects: "Dự án",
  allocations: "Phân bổ Cụm máy",
  unallocated: "Cụm chờ gán máy",
  map: "Sơ đồ 154 Máy",
  running: "Máy đang vận hành",
  reports: "Báo cáo",
  report_projects: "Báo cáo Dự án",
  report_errors: "Báo cáo Nhóm lỗi",
  qr_list: "Tem QR 154 Máy",
  stock: "Kho nhựa & Vật tư",
  inventory_tx: "Kho nhựa & Vật tư",
  audit: "Sổ cái Biến động",
  teams: "Nhân viên & Tổ đội",
  post_process: "Hậu kỳ",
  accounts: "Nhân viên & Tổ đội",
  settings: "Cài đặt",
};

function LiveClockBadge() {
  const [liveClock, setLiveClock] = useState("");

  useEffect(() => {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    const tick = () => setLiveClock(fmt.format(new Date()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700"
      title="Đồng hồ chạy từng giây • Đồng bộ khi mở màn hình, sau khi lưu và trong lúc xem"
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
      <span>Live</span>
      {liveClock && (
        <span className="font-mono tabular-nums text-slate-700">
          {liveClock}
        </span>
      )}
    </span>
  );
}

export default function HomePage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [factory, setFactory] = useState<FactoryBootstrap | null>(null);
  const [loadedView, setLoadedView] = useState("");
  const [loadedQuery, setLoadedQuery] = useState("");
  const [qrLinkPending, setQrLinkPending] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [activeRoute, setActiveRoute] = useState<AppViewRoute>("dashboard");
  const [reportSubTab, setReportSubTab] = useState<ReportSubTab>("daily");
  const [reportDays, setReportDays] = useState(7);
  const [searchRequest, setSearchRequest] = useState<FactorySearch>(EMPTY_SEARCH);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [selectedMachine, setSelectedMachine] = useState<MachineInfo | null>(null);
  const [selectedStatue, setSelectedStatue] = useState<{
    duAn: string;
    cumChiTiet: string;
  } | null>(null);
  const [projectFocusTarget, setProjectFocusTarget] = useState<{
    duAn: string;
    cumChiTiet: string;
    seq: number;
  } | null>(null);
  const [initialMachineFilterStatus, setInitialMachineFilterStatus] = useState<string>("");
  const [prefillReprint, setPrefillReprint] = useState<CompletedFile | null>(null);

  const [qrOpen, setQrOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const qrOpenRef = useRef(false);
  const syncRequestRef = useRef<AbortController | null>(null);
  const lastSyncMsRef = useRef(0);
  const factorySnapshotRef = useRef<FactorySnapshot | null>(null);
  const failStreakRef = useRef(0);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const viewRef = useRef({ key: "", query: "", report: false, onDemand: false });
  const reportCacheRef = useRef(new Map<string, FactorySnapshot>());

  const role = factory?.teamContext?.vaiTro || user?.vaiTro || "";
  const effectiveIsBoss = factory?.permissions.isBoss ??
    ["Trưởng Bộ phận In 3D", "Quản lý", "TBP", "Trưởng bộ phận"].includes(role.trim());
  const isHauKyHead = isPostProcessHeadRole(role);
  const isHauKyLead = isPostProcessLeadRole(role);
  const isHauKyMember = isPostProcessMemberRole(role);
  const isHauKyRestricted = isHauKyHead || isHauKyLead || isHauKyMember;
  const effectiveRoute: AppViewRoute = isHauKyHead
    ? "post_process"
    : isHauKyMember
      ? "projects"
      : isHauKyLead
      ? activeRoute === "projects" ? "projects" : "handover"
      : activeRoute === "post_process" && !effectiveIsBoss ? "dashboard" : activeRoute;

  const reportScope = effectiveRoute === "reports" && reportSubTab === "stock" ? "stock" : "";
  const isReport = effectiveRoute === "reports" || effectiveRoute === "report_projects" || effectiveRoute === "report_errors";
  const onDemand = isReport || effectiveRoute === "search";
  const hasReportDays = effectiveRoute === "reports";
  const viewKey = hasReportDays ? [effectiveRoute, reportScope, reportDays].join(":") : effectiveRoute;
  const factoryParams = new URLSearchParams({ view: effectiveRoute });
  if (reportScope) factoryParams.set("report", reportScope);
  if (hasReportDays) factoryParams.set("days", String(reportDays));
  if (effectiveRoute === "search") {
    factoryParams.set("lookup", "1");
    if (searchRequest.catalog) factoryParams.set("catalog", "1");
    if (searchRequest.project) factoryParams.set("project", searchRequest.project);
    if (searchRequest.cluster) factoryParams.set("cluster", searchRequest.cluster);
    if (searchRequest.status) factoryParams.set("status", searchRequest.status);
    if (searchRequest.term) factoryParams.set("q", searchRequest.term);
    if (searchRequest.page && searchRequest.page > 1) factoryParams.set("page", String(searchRequest.page));
    if (searchRequest.edit) factoryParams.set("edit", "1");
  }
  if (!isHauKyRestricted) {
    if (selectedMachine) factoryParams.set("machine", selectedMachine.id);
    if (selectedStatue) {
      factoryParams.set("statue", "1");
      if (onDemand) {
        factoryParams.set("statueProject", selectedStatue.duAn);
        factoryParams.set("statueCluster", selectedStatue.cumChiTiet);
      }
    }
    if (qrOpen || qrLinkPending) factoryParams.set("qr", "1");
  }
  const factoryQuery = factoryParams.toString();
  const idleScreen = !selectedMachine && !selectedStatue &&
    ["stock", "accounts", "teams", "audit", "settings"].includes(effectiveRoute);
  const pollInterval = idleScreen ? 30000 : 15000;

  useEffect(() => {
    if (effectiveRoute !== "search") setSearchRequest(EMPTY_SEARCH);
  }, [effectiveRoute]);

  useEffect(() => {
    qrOpenRef.current = qrOpen;
  }, [qrOpen]);

  const syncFactory = useCallback(async (fresh = false, silent = false) => {
    if (syncRequestRef.current && !fresh) return;
    syncRequestRef.current?.abort();
    const request = new AbortController();
    const view = viewRef.current;
    const snapshot = factorySnapshotRef.current;
    const baseline = snapshot?.query === view.query ? snapshot : null;
    syncRequestRef.current = request;
    if (!silent) {
      setSyncing(true);
      setSyncError(null);
    }
    try {
      const headers = new Headers();
      if (baseline?.etag) headers.set("If-None-Match", baseline.etag);
      if (!view.onDemand) headers.set(FACTORY_PARTS_HEADER, baseline?.parts || "");
      const res = await fetch(`/api/factory?${view.query}${fresh ? "&fresh=1" : ""}`, {
        cache: "no-store",
        headers,
        signal: request.signal,
      });
      if (request.signal.aborted) return;
      if (res.status === 401) {
        factorySnapshotRef.current = null;
        lastSyncMsRef.current = 0;
        forgetPhotoDrafts();
        setUser(null);
        setFactory(null);
        setLoadedView("");
        setLoadedQuery("");
        reportCacheRef.current.clear();
        try {
          localStorage.removeItem(CACHE_KEY);
        } catch {}
        return;
      }
      if (res.status !== 304) {
        const data = await res.json();
        if (request.signal.aborted) return;
        if (!res.ok) {
          throw new Error(data.error || "Không thể đồng bộ Google Sheets");
        }
        const typed = data as FactoryBootstrap;
        const reused = res.headers.get(FACTORY_REUSE_HEADER);
        if (reused) {
          const keys = reused.split(",");
          if (!baseline || keys.some((key) => !FACTORY_PARTS.some((part) => part === key) ||
            !Object.prototype.hasOwnProperty.call(baseline.data, key))) {
            factorySnapshotRef.current = null;
            throw new Error("Cần tải lại dữ liệu màn hình");
          }
          for (const key of FACTORY_PARTS) {
            if (keys.includes(key)) Object.assign(typed, { [key]: baseline.data[key] });
          }
        }
        const current: FactorySnapshot = {
          query: view.query,
          data: typed,
          etag: res.headers.get("etag") || "",
          parts: res.headers.get(FACTORY_PARTS_HEADER) || "",
        };
        factorySnapshotRef.current = current;
        setFactory(typed);
        setLoadedView(view.key);
        setLoadedQuery(view.query);
        if (view.report && !new URLSearchParams(view.query).has("statue")) {
          reportCacheRef.current.set(view.query, current);
        }
        setSelectedMachine((prev) => {
          if (!prev || !typed.machines || !new URLSearchParams(view.query).has("machine")) return prev;
          const next = typed.machines.find((item) => item.id === prev.id) || null;
          if (!next) return null;
          return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
        });
        try {
          if (!view.onDemand) localStorage.setItem(CACHE_KEY, JSON.stringify({ view: view.key, data: typed }));
        } catch {}
      }
      failStreakRef.current = 0;
      lastSyncMsRef.current = Date.now();
      setSyncError(null);
      if (fresh && !silent) {
        if (!view.report) reportCacheRef.current.clear();
        bcRef.current?.postMessage({ type: "mutated" });
      }
    } catch (err) {
      if (request.signal.aborted) return;
      failStreakRef.current += 1;
      if (!silent || failStreakRef.current >= 3) {
        setSyncError(err instanceof Error ? err.message : "Mất kết nối máy chủ");
      }
    } finally {
      if (syncRequestRef.current === request) {
        syncRequestRef.current = null;
        setSyncing(false);
      }
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    async function checkSession() {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (mounted && data.user) {
            const url = new URLSearchParams(window.location.search);
            setQrLinkPending(url.has("qr") || url.has("machine"));
            setUser(data.user);
            try {
              const cached = localStorage.getItem(CACHE_KEY);
              if (cached) {
                const parsed = JSON.parse(cached) as { view: string; data: FactoryBootstrap };
                if (parsed?.data?.user?.maNv === data.user.maNv && parsed.data.counts) {
                  setFactory(parsed.data);
                  setLoadedView(parsed.view);
                }
              }
            } catch {}
          }
        }
      } finally {
        if (mounted) setAuthChecked(true);
      }
    }
    void checkSession();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    viewRef.current = { key: viewKey, query: factoryQuery, report: isReport, onDemand };
    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = () => {
      if (cancelled || onDemand) return;
      const delay =
        failStreakRef.current === 0
          ? pollInterval
          : failStreakRef.current === 1
          ? 30000
          : 60000;
      timerId = setTimeout(async () => {
        if (cancelled) return;
        if (document.visibilityState === "visible" && !qrOpenRef.current) {
          await syncFactory(false, true);
        }
        scheduleNext();
      }, delay);
    };

    const report = isReport ? reportCacheRef.current.get(factoryQuery) : undefined;
    if (report) {
      factorySnapshotRef.current = report;
      setFactory(report.data);
      setLoadedView(viewKey);
      setLoadedQuery(factoryQuery);
      setSyncError(null);
    } else {
      void syncFactory(false, false).finally(scheduleNext);
    }

    const handleWakeup = () => {
      if (
        !onDemand && document.visibilityState === "visible" &&
        !qrOpenRef.current &&
        Date.now() - lastSyncMsRef.current > 10000
      ) {
        void syncFactory(false, true);
      }
    };
    window.addEventListener("focus", handleWakeup);
    document.addEventListener("visibilitychange", handleWakeup);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      bc = new BroadcastChannel("vinalpha_live_sync");
      bcRef.current = bc;
      bc.onmessage = (event) => {
        if (event.data?.type !== "mutated") return;
        reportCacheRef.current.clear();
        if (!onDemand && document.visibilityState === "visible" && !qrOpenRef.current && !syncRequestRef.current) {
          void syncFactory(true, true);
        }
      };
    }

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
      syncRequestRef.current?.abort();
      syncRequestRef.current = null;
      factorySnapshotRef.current = null;
      setSyncing(false);
      window.removeEventListener("focus", handleWakeup);
      document.removeEventListener("visibilitychange", handleWakeup);
      if (bc) {
        bc.close();
        if (bcRef.current === bc) bcRef.current = null;
      }
    };
  }, [user, syncFactory, factoryQuery, viewKey, pollInterval, isReport, onDemand]);

  // URL deep-link (?qr=A01 or ?machine=A01)
  useEffect(() => {
    if (!qrLinkPending || !factory?.machines) return;
    if (typeof window === "undefined" || !window.location.search) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("qr") || params.get("machine");
    if (!code) return;
    const hit = matchMachineByQrCode(code, factory.machines);
    if (hit) {
      setSelectedMachine(hit);
    }
    params.delete("qr");
    params.delete("machine");
    const nextSearch = params.toString();
    const nextUrl =
      window.location.pathname +
      (nextSearch ? `?${nextSearch}` : "") +
      window.location.hash;
    window.history.replaceState({}, "", nextUrl);
    setQrLinkPending(false);
  }, [factory?.machines, qrLinkPending]);

  const slicerAccounts = useMemo(() => {
    if (!factory?.accounts) return [];
    return factory.accounts
      .filter(
        (a) =>
          a.trangThai !== "Khóa" &&
          (/slic/i.test(a.vaiTro) || /trưởng bộ phận|quản lý|tbp/i.test(a.vaiTro))
      )
      .sort((a, b) => {
        const aIsSlicer = /slic/i.test(a.vaiTro) ? 0 : 1;
        const bIsSlicer = /slic/i.test(b.vaiTro) ? 0 : 1;
        if (aIsSlicer !== bIsSlicer) return aIsSlicer - bIsSlicer;
        return a.tenNv.localeCompare(b.tenNv, "vi");
      })
      .map((a) => ({ maNv: a.maNv, tenNv: a.tenNv }));
  }, [factory?.accounts]);

  const hauKyAccounts = useMemo(() => {
    if (!factory?.accounts) return [];
    return factory.accounts
      .filter((a) => a.trangThai !== "Khóa" && isPostProcessLeadRole(a.vaiTro))
      .sort((a, b) => a.tenNv.localeCompare(b.tenNv, "vi"))
      .map((a) => ({ maNv: a.maNv, tenNv: a.tenNv }));
  }, [factory?.accounts]);

  function handleNavigateFromDashboard(
    tab: "machines" | "handover" | "search" | "admin" | "reports",
    sub?: string
  ) {
    if (tab === "reports") {
      if (sub === "projects") {
        setReportSubTab("projects");
        setActiveRoute("report_projects");
      } else if (sub === "errors") {
        setReportSubTab("errors");
        setActiveRoute("report_errors");
      } else if (sub === "stock") {
        setReportSubTab("stock");
        setActiveRoute("reports");
      } else {
        setReportSubTab("daily");
        setActiveRoute("reports");
      }
    } else if (tab === "machines") {
      setInitialMachineFilterStatus(sub || "");
      setSelectedMachine(null);
      setActiveRoute("clusters");
    } else if (tab === "handover") {
      if (sub === "slice") setActiveRoute("slicing");
      else if (sub === "reprint") setActiveRoute("reprint");
      else setActiveRoute("handover");
    } else if (tab === "admin") {
      if (sub === "inventory") setActiveRoute("stock");
      else if (sub === "maintenance") setActiveRoute("maintenance");
      else if (sub === "inventory_tx") setActiveRoute("inventory_tx");
      else if (sub === "allocations") setActiveRoute("allocations");
      else if (sub === "accounts") setActiveRoute("accounts");
      else if (sub === "audit") setActiveRoute("audit");
      else setActiveRoute("errors");
    } else {
      setActiveRoute("search");
    }
  }

  async function handleLogout() {
    forgetPhotoDrafts();
    reportCacheRef.current.clear();
    await fetch("/api/auth/logout", { method: "POST" });
    syncRequestRef.current?.abort();
    factorySnapshotRef.current = null;
    setUser(null);
    setFactory(null);
    setLoadedView("");
    try {
      localStorage.removeItem(CACHE_KEY);
    } catch {}
  }

  if (!authChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-600">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <RefreshCw className="h-4 w-4 animate-spin text-blue-600" />
          Đang khởi động VinAlpha In 3D...
        </div>
      </main>
    );
  }

  if (!user) {
    return <AuthGate onAuthenticated={(u) => setUser(u)} />;
  }

  const pendingAccountsCount = factory?.counts.pendingAccounts || 0;
  const openErrorsCount = factory?.stats.openErrorsCount || 0;
  const handoverCount = (isHauKyRestricted ? factory?.counts.hauKyWaiting : factory?.counts.handover) || 0;
  const slicingCount = factory?.counts.slicing || 0;
  const drawerAlertDot = !isHauKyRestricted && pendingAccountsCount > 0;

  const isHandoverFamily =
    effectiveRoute === "handover" ||
    (!isHauKyRestricted &&
      (effectiveRoute === "reprint" || effectiveRoute === "slicing"));
  const handoverSubTab =
    !isHauKyRestricted && effectiveRoute === "reprint"
      ? "reprint"
      : !isHauKyRestricted && effectiveRoute === "slicing"
      ? "slice"
      : "bg";

  const isAdminFamily =
    !isHauKyRestricted &&
    (effectiveRoute === "errors" ||
      effectiveRoute === "maintenance" ||
      effectiveRoute === "stock" ||
      effectiveRoute === "inventory_tx" ||
      effectiveRoute === "allocations" ||
      effectiveRoute === "unallocated" ||
      effectiveRoute === "teams" ||
      effectiveRoute === "accounts" ||
      effectiveRoute === "audit" ||
      effectiveRoute === "settings");
  const adminSubTab: AdminSubTab =
    effectiveRoute === "stock"
      ? "stock"
      : effectiveRoute === "inventory_tx"
      ? "inventory_tx"
      : effectiveRoute === "allocations"
      ? "allocations"
      : effectiveRoute === "unallocated"
      ? "unallocated"
      : effectiveRoute === "teams"
      ? "teams"
      : effectiveRoute === "accounts"
      ? "accounts"
      : effectiveRoute === "audit"
      ? "audit"
      : effectiveRoute === "settings"
      ? "settings"
      : effectiveRoute === "maintenance"
      ? "maintenance"
      : "errors";

  return (
    <div className="min-h-screen bg-slate-100 pb-24 text-slate-900">
      {/* Top AppSheet Header Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-800 active:bg-slate-100"
              title="Menu AppSheet"
            >
              <Menu className="h-5 w-5" />
              {drawerAlertDot && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-600" />
              )}
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-extrabold text-slate-900">
                  {isHauKyRestricted && effectiveRoute === "projects"
                    ? "Tiến độ Tượng phụ trách"
                    : ROUTE_TITLES[effectiveRoute]}
                </h1>
                {!onDemand && <LiveClockBadge />}
              </div>
              <div className="truncate text-[11px] font-medium text-slate-500">
                {user.tenNv} ({user.maNv}) • {user.chucVu || user.vaiTro}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {!isHauKyRestricted && (
              <button
                type="button"
                onClick={() => setActiveRoute("ai")}
                className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold shadow-sm ${
                  effectiveRoute === "ai"
                    ? "border-violet-600 bg-violet-600 text-white"
                    : "border-violet-200 bg-violet-50 text-violet-700"
                }`}
                title="Trợ lý AI Xưởng"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">AI</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void syncFactory(true)}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 shadow-sm active:bg-slate-50"
              title="Đồng bộ Google Sheets"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncing ? "animate-spin text-blue-600" : ""}`}
              />
            </button>

            {!isHauKyRestricted && (
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-bold text-white shadow-sm active:bg-blue-700"
              >
                <QrCode className="h-4 w-4" />
                <span>Quét QR</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl">
        {syncError && (
          <div className="mx-3 mt-3 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            <span className="flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {syncError}
            </span>
            <button
              type="button"
              onClick={() => void syncFactory(true)}
              className="shrink-0 rounded-lg bg-red-600 px-2.5 py-1 text-white"
            >
              Thử lại
            </button>
          </div>
        )}

        {loadedView !== viewKey && !syncError && (
          <p role="status" className="p-4 text-center text-sm text-slate-500">Đang tải dữ liệu màn hình…</p>
        )}
        {!isHauKyRestricted && effectiveRoute === "dashboard" && !selectedMachine &&
          <ResumeMachineDraft key={user.maNv} user={user.maNv} />}
        {loadedView === viewKey && <>
        {!isHauKyRestricted && effectiveRoute === "dashboard" && (
          <DashboardTab
            stats={factory?.stats || null}
            aiInsights={factory?.aiAlertsEnabled ? factory?.aiInsights : undefined}
            showAiAlerts={Boolean(factory?.aiAlertsEnabled)}
            sectionMode="all"
            onOpenQr={() => setQrOpen(true)}
            onOpenAi={() => setActiveRoute("ai")}
            onNavigate={handleNavigateFromDashboard}
            onSelectStatue={setSelectedStatue}
          />
        )}

        {!isHauKyRestricted && effectiveRoute === "ai" && (
          <AiHubView
            insights={factory?.aiInsights}
            machines={factory?.machines || []}
            canManage={Boolean(factory?.permissions.canManage)}
            onSelectMachine={(m) => setSelectedMachine(m)}
            onNavigateRoute={(r) => setActiveRoute(r)}
            onAfterMutate={() => syncFactory(true)}
            onOpenSettings={() => setActiveRoute("settings")}
          />
        )}

        {!isHauKyRestricted &&
          (effectiveRoute === "reports" ||
            effectiveRoute === "report_projects" ||
            effectiveRoute === "report_errors") && (
          <ReportsView
            activeTab={reportSubTab}
            days={reportDays}
            onChangeDays={setReportDays}
            onRefresh={() => syncFactory(true)}
            refreshing={syncing}
            onChangeTab={(t: ReportSubTab) => {
              setReportSubTab(t);
              if (t === "projects") setActiveRoute("report_projects");
              else if (t === "errors") setActiveRoute("report_errors");
              else setActiveRoute("reports");
            }}
            dailyReports={factory?.dailyReports || []}
            dailyPlasticDays={factory?.dailyPlasticDays || []}
            clusterPlasticBalances={factory?.clusterPlasticBalances || []}
            stats={factory?.stats || null}
            materials={factory?.materials || []}
            onSelectStatue={setSelectedStatue}
          />
        )}

        {!isHauKyRestricted && effectiveRoute === "clusters" && (
          <MachinesTab
            machines={factory?.machines || []}
            clusterOverview={factory?.stats.clusterOverview}
            teamContext={factory?.teamContext || null}
            initialFilterStatus={initialMachineFilterStatus}
            onSelectMachine={setSelectedMachine}
            onOpenQr={() => setQrOpen(true)}
          />
        )}

        {isHandoverFamily && (
          <HandoverTab
            userId={user.maNv}
            subTab={handoverSubTab}
            standaloneMode={isHauKyRestricted}
            tabCounts={{
              bg: handoverCount,
              slice: slicingCount,
              reprint: factory?.stats.reprintCount || 0,
            }}
            onChangeSubTab={(s) =>
              setActiveRoute(
                s === "reprint" ? "reprint" : s === "slice" ? "slicing" : "handover"
              )
            }
            bgItems={factory?.handoverItems || []}
            receivedItems={factory?.receivedHandoverItems || []}
            reprintItems={factory?.reprintRequests || []}
            completedFiles={factory?.completedFiles || []}
            sliceItems={factory?.slicingItems || []}
            projectFiles={factory?.projectFiles || []}
            projectNames={factory?.projectNames || []}
            materials={factory?.materials || []}
            allocations={factory?.allocations || []}
            teams={factory?.teams || []}
            slicerAccounts={slicerAccounts}
            hauKyAccounts={hauKyAccounts}
            teamContext={factory?.teamContext || null}
            isBoss={effectiveIsBoss}
            canManageReprint={Boolean(factory?.permissions.canManage)}
            canSlice={Boolean(factory?.permissions.canSlice)}
            canConfirmHauKy={Boolean(
              effectiveIsBoss ||
                factory?.permissions.canConfirmHauKy ||
                isPostProcessLeadRole(user.vaiTro)
            )}
            isPostProcessLead={isHauKyRestricted}
            prefillReprint={prefillReprint}
            onClearPrefill={() => setPrefillReprint(null)}
            onAfterMutate={() => syncFactory(true)}
          />
        )}

        {!isHauKyRestricted && effectiveRoute === "search" && (
          <SearchTab
            request={searchRequest}
            onRequest={setSearchRequest}
            loading={loadedQuery !== factoryQuery}
            loadFailed={Boolean(syncError)}
            projects={factory?.searchProjects || []}
            files={factory?.searchFiles || []}
            clusters={factory?.searchClusters || []}
            total={factory?.searchTotal || 0}
            page={factory?.searchPage || 1}
            projectFiles={factory?.projectFiles || []}
            projectNames={factory?.projectNames || []}
            materials={factory?.materials || []}
            allocations={factory?.allocations || []}
            teams={factory?.teams || []}
            slicerAccounts={slicerAccounts}
            hauKyAccounts={hauKyAccounts}
            teamContext={factory?.teamContext || null}
            stats={factory?.stats || null}
            clusterPlasticBalances={factory?.clusterPlasticBalances || []}
            isBoss={effectiveIsBoss}
            canManage={Boolean(factory?.permissions.canManage)}
            canSlice={Boolean(factory?.permissions.canSlice)}
            onSelectStatue={setSelectedStatue}
            onTriggerReprint={(prefill) => {
              setPrefillReprint(prefill);
              setActiveRoute("reprint");
            }}
            onAfterMutate={() => syncFactory(true)}
          />
        )}

        {effectiveRoute === "post_process" && (
          <HauKyProgressView
            projectFiles={factory?.projectFiles || []}
            allocations={factory?.allocations || []}
            management={factory?.postProcessManagement}
            readOnly
            onAfterMutate={() => syncFactory(true)}
          />
        )}

        {effectiveRoute === "projects" &&
          (isHauKyRestricted ? (
            <HauKyProgressView
              projectFiles={factory?.projectFiles || []}
              allocations={factory?.allocations || []}
              readOnly={isHauKyMember}
              onAfterMutate={() => syncFactory(true)}
            />
          ) : (
            <ProjectsManagerView
              projectFiles={factory?.projectFiles || []}
              projectNames={factory?.projectNames || []}
              materials={factory?.materials || []}
              allocations={factory?.allocations || []}
              teams={factory?.teams || []}
              slicerAccounts={slicerAccounts}
              hauKyAccounts={hauKyAccounts}
              teamContext={factory?.teamContext || null}
              stats={factory?.stats || null}
              clusterPlasticBalances={factory?.clusterPlasticBalances || []}
              focusTarget={projectFocusTarget}
              isBoss={effectiveIsBoss}
              canEdit={Boolean(factory?.permissions.canSlice)}
              canManage={Boolean(factory?.permissions.canManage)}
              onSelectStatue={setSelectedStatue}
              onTriggerReprint={(prefill) => {
                setPrefillReprint(prefill);
                setActiveRoute("reprint");
              }}
              onAfterMutate={() => syncFactory(true)}
            />
          ))}

        {!isHauKyRestricted &&
          (effectiveRoute === "map" ||
            effectiveRoute === "running" ||
            effectiveRoute === "qr_list") && (
          <FloorMapView
            mode={
              effectiveRoute === "running"
                ? "running"
                : effectiveRoute === "qr_list"
                ? "qr_list"
                : "map"
            }
            machines={factory?.machines || []}
            onSelectMachine={setSelectedMachine}
            onOpenQr={() => setQrOpen(true)}
          />
        )}

        {isAdminFamily && (
          <AdminTab
            user={user}
            subTab={adminSubTab}
            standalone={true}
            onChangeSubTab={(s) => {
              if (s === "errors") setActiveRoute("errors");
              else if (s === "maintenance") setActiveRoute("maintenance");
              else if (s === "stock") setActiveRoute("stock");
              else if (s === "inventory_tx" || s === "inventory")
                setActiveRoute("inventory_tx");
              else if (s === "allocations") setActiveRoute("allocations");
              else if (s === "unallocated") setActiveRoute("unallocated");
              else if (s === "teams") setActiveRoute("teams");
              else if (s === "accounts") setActiveRoute("accounts");
              else if (s === "audit") setActiveRoute("audit");
              else if (s === "settings") setActiveRoute("settings");
            }}
            errorItems={factory?.errorItems || []}
            canFix={Boolean(factory?.permissions.canTech)}
            materials={factory?.materials || []}
            transactions={factory?.transactions || []}
            projectNames={factory?.projectNames || []}
            machineNames={factory?.machineNames || []}
            accounts={factory?.accounts || []}
            teams={factory?.teams || []}
            isBoss={effectiveIsBoss}
            unactivatedStaff={factory?.unactivatedStaff || []}
            canManage={Boolean(factory?.permissions.canManage)}
            roles={factory?.roles || []}
            allocations={factory?.allocations || []}
            projectFiles={factory?.projectFiles || []}
            dailyPlasticDays={factory?.dailyPlasticDays || []}
            clusterPlasticBalances={factory?.clusterPlasticBalances || []}
            projectPlasticPools={factory?.projectPlasticPools || []}
            onSelectStatue={setSelectedStatue}
            onLoggedOut={handleLogout}
            onAfterMutate={() => syncFactory(true)}
          />
        )}
        </>}
      </main>

      {/* Bottom Navigation Bar */}
      {!isHauKyHead && !isHauKyMember && <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md">
        {isHauKyRestricted ? (
          <div className="mx-auto grid max-w-2xl grid-cols-2 px-2 py-1.5">
            {[
              {
                key: "handover" as AppViewRoute,
                label: "Bàn giao",
                icon: CheckSquare,
                badge: handoverCount,
              },
              {
                key: "projects" as AppViewRoute,
                label: "Tiến độ Tượng",
                icon: FolderKanban,
                badge: 0,
              },
            ].map((item) => {
              const Icon = item.icon;
              const active = effectiveRoute === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveRoute(item.key)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold transition ${
                    active ? "text-indigo-700" : "text-slate-500"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{item.label}</span>
                  {item.badge > 0 && (
                    <span className="absolute right-8 top-0.5 rounded-full bg-red-600 px-1.5 text-[9px] font-extrabold text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className={`mx-auto grid max-w-2xl px-1 py-1.5 ${effectiveIsBoss ? "grid-cols-7" : "grid-cols-6"}`}>
            {[
              {
                key: "dashboard" as AppViewRoute,
                label: "Dashboard",
                icon: LayoutDashboard,
                badge: 0,
              },
              {
                key: "clusters" as AppViewRoute,
                label: "Chọn Cụm",
                icon: Cpu,
                badge: 0,
              },
              {
                key: "handover" as AppViewRoute,
                label: "Bàn giao",
                icon: CheckSquare,
                badge: handoverCount,
              },
              {
                key: "errors" as AppViewRoute,
                label: "Máy lỗi",
                icon: AlertTriangle,
                badge: openErrorsCount,
              },
              {
                key: "search" as AppViewRoute,
                label: "Tra cứu",
                icon: Search,
                badge: 0,
              },
              {
                key: "reports" as AppViewRoute,
                label: "Báo cáo",
                icon: BarChart3,
                badge: 0,
              },
              ...(effectiveIsBoss
                ? [{ key: "post_process" as AppViewRoute, label: "Hậu kỳ", icon: FolderKanban, badge: 0 }]
                : []),
            ].map((item) => {
              const Icon = item.icon;
              const active =
                item.key === "reports"
                  ? effectiveRoute === "reports" ||
                    effectiveRoute === "report_projects" ||
                    effectiveRoute === "report_errors"
                  : item.key === "handover"
                  ? effectiveRoute === "handover" ||
                    effectiveRoute === "slicing" ||
                    effectiveRoute === "reprint"
                  : item.key === "errors"
                  ? effectiveRoute === "errors" ||
                    effectiveRoute === "maintenance"
                  : effectiveRoute === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    if (item.key === "clusters") {
                      setInitialMachineFilterStatus("");
                    }
                    if (item.key === "reports") {
                      setReportSubTab("daily");
                    }
                    setActiveRoute(item.key);
                  }}
                  className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold transition ${
                    active ? "text-blue-600" : "text-slate-500"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="truncate">{item.label}</span>
                  {item.badge > 0 && (
                    <span className="absolute right-2 top-0.5 rounded-full bg-red-600 px-1.5 text-[9px] font-extrabold text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </nav>}

      {/* AppSheet Drawer Menu (☰) */}
      <AppDrawerMenu
        open={drawerOpen}
        activeRoute={effectiveRoute}
        user={user}
        isPostProcessLead={isHauKyLead}
        isPostProcessHead={isHauKyHead}
        isPostProcessMember={isHauKyMember}
        canManagePostProcess={Boolean(factory?.canManagePostProcess ?? factory?.postProcessManagement)}
        counts={{
          handover: handoverCount,
          slicing: slicingCount,
          errors: openErrorsCount,
          maintenance:
            factory?.stats.openMaintenanceCount ??
            factory?.stats.machineCounts.maintenance ??
            0,
          reprint: factory?.stats.reprintCount || 0,
          lowStock: factory?.stats.lowStockCount || 0,
          pendingAccounts: pendingAccountsCount,
          unallocated: factory?.counts.unallocated || 0,
          printing: factory?.stats.machineCounts.printing || 0,
          aiAlerts: factory?.counts.aiAlerts || 0,
        }}
        onClose={() => setDrawerOpen(false)}
        onSelectRoute={(r) => {
          if (r === "clusters") setInitialMachineFilterStatus("");
          if (r === "reports") setReportSubTab("daily");
          else if (r === "report_projects") setReportSubTab("projects");
          else if (r === "report_errors") setReportSubTab("errors");
          setActiveRoute(r);
        }}
        onOpenQr={isHauKyRestricted ? undefined : () => setQrOpen(true)}
        onLogout={() => void handleLogout()}
      />

      {!isHauKyRestricted && (
        <>
          {/* Global Machine Action Drawer (opens over any screen) */}
          <MachineActionDrawer
            key={JSON.stringify([user.maNv, selectedMachine?.id, selectedMachine?.openError?.id, selectedMachine?.status])}
            selectedMachine={selectedMachine}
            printOptionsByCluster={factory?.printOptionsByCluster}
            projectNames={factory?.projectNames}
            projectFiles={factory?.projectFiles}
            allocations={factory?.allocations}
            clusterPlasticBalances={factory?.clusterPlasticBalances}
            aiInsights={factory?.aiAlertsEnabled ? factory?.aiInsights : undefined}
            teamContext={factory?.teamContext || null}
            canFix={factory?.permissions.canTech}
            canManage={factory?.permissions.canManage}
            currentUserMaNv={user.maNv}
            onClose={() => setSelectedMachine(null)}
            onRefresh={() => syncFactory(true)}
          />

          {/* Global Statue 8-Metric Summary Modal */}
          <StatueSummaryModal
            target={selectedStatue}
            stats={factory?.stats || null}
            projectFiles={factory?.projectFiles || []}
            clusterPlasticBalances={factory?.clusterPlasticBalances || []}
            onClose={() => setSelectedStatue(null)}
            onOpenFiles={(t) => {
              setProjectFocusTarget({
                duAn: t.duAn,
                cumChiTiet: t.cumChiTiet,
                seq: Date.now(),
              });
              setActiveRoute("projects");
            }}
          />

          {/* QR Scanner Modal */}
          <QrScannerModal
            open={qrOpen}
            machines={factory?.machines}
            onClose={() => setQrOpen(false)}
            onMachineFound={(machine) => {
              setQrOpen(false);
              setSelectedMachine(machine);
            }}
          />
        </>
      )}
    </div>
  );
}
