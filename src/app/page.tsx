"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  Cpu,
  LayoutDashboard,
  QrCode,
  RefreshCw,
  Search,
  Settings,
} from "lucide-react";
import { AuthGate, type AuthUser } from "@/components/AuthGate";
import { QrScannerModal } from "@/components/QrScannerModal";
import { DashboardTab, type DashboardStats } from "@/components/DashboardTab";
import { MachinesTab } from "@/components/MachinesTab";
import {
  HandoverTab,
  type CompletedFile,
  type HandoverItem,
  type ReprintItem,
  type SliceItem,
} from "@/components/HandoverTab";
import { SearchTab } from "@/components/SearchTab";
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
  ClusterTab,
  MachineErrorRow,
  MachineInfo,
  PrintOptionsTree,
  ProjectRow,
} from "@/lib/factory";

type MainTab = "dashboard" | "machines" | "handover" | "search" | "admin";

interface FactoryBootstrap {
  user: AuthUser;
  permissions: {
    canManage: boolean;
    canTech: boolean;
    canSlice: boolean;
    isBoss: boolean;
  };
  stats: DashboardStats;
  machines: MachineInfo[];
  printOptionsByCluster: Record<ClusterTab, PrintOptionsTree>;
  handoverItems: HandoverItem[];
  reprintRequests: ReprintItem[];
  completedFiles: CompletedFile[];
  slicingItems: SliceItem[];
  errorItems: MachineErrorRow[];
  materials: MaterialItem[];
  transactions: InventoryTx[];
  projectNames: string[];
  machineNames: string[];
  accounts: WebAccountItem[];
  unactivatedStaff: UnactivatedStaffItem[];
  roles: string[];
  allocations: AllocationRow[];
  projectFiles: ProjectRow[];
  fetchedAt: string;
}

const CACHE_KEY = "vinalpha_factory_cache_v2";

export default function HomePage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [factory, setFactory] = useState<FactoryBootstrap | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<MainTab>("dashboard");
  const [handoverSubTab, setHandoverSubTab] = useState<"bg" | "reprint" | "slice">("bg");
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>("errors");

  const [selectedMachine, setSelectedMachine] = useState<MachineInfo | null>(null);
  const [initialMachineFilterStatus, setInitialMachineFilterStatus] = useState<string>("");
  const [prefillReprint, setPrefillReprint] = useState<CompletedFile | null>(null);

  const [qrOpen, setQrOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const syncFactory = useCallback(async (fresh = false) => {
    setSyncing(true);
    setSyncError(null);
    try {
      const res = await fetch(`/api/factory${fresh ? "?fresh=1" : ""}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        setUser(null);
        setFactory(null);
        try {
          localStorage.removeItem(CACHE_KEY);
        } catch {}
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Không thể đồng bộ Google Sheets");
      }
      const typed = data as FactoryBootstrap;
      setFactory(typed);
      setSelectedMachine((prev) =>
        prev ? typed.machines.find((item) => item.id === prev.id) || null : null
      );
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(typed));
      } catch {}
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "Mất kết nối máy chủ");
    } finally {
      setSyncing(false);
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
            setUser(data.user);
            try {
              const cached = localStorage.getItem(CACHE_KEY);
              if (cached) {
                const parsed = JSON.parse(cached) as FactoryBootstrap;
                if (parsed?.user?.maNv === data.user.maNv && parsed.stats) {
                  setFactory(parsed);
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
    void syncFactory(false);

    // Silent background refresh every 45s while app is open
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncFactory(false);
      }
    }, 45000);
    return () => clearInterval(timer);
  }, [user, syncFactory]);

  function handleNavigate(tab: "machines" | "handover" | "search" | "admin", sub?: string) {
    if (tab === "machines") {
      setInitialMachineFilterStatus(sub || "");
      setSelectedMachine(null);
      setActiveTab("machines");
    } else if (tab === "handover") {
      if (sub === "bg" || sub === "reprint" || sub === "slice") {
        setHandoverSubTab(sub);
      }
      setActiveTab("handover");
    } else if (tab === "admin") {
      if (
        sub === "errors" ||
        sub === "inventory" ||
        sub === "allocations" ||
        sub === "accounts" ||
        sub === "audit"
      ) {
        setAdminSubTab(sub);
      }
      setActiveTab("admin");
    } else {
      setActiveTab(tab);
    }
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

  const pendingAccountsCount =
    factory?.accounts.filter((a) => a.trangThai === "Chờ duyệt").length || 0;
  const adminAlertCount =
    pendingAccountsCount + (factory?.stats.openErrorsCount || 0);
  const handoverAlertCount =
    (factory?.handoverItems.length || 0) + (factory?.slicingItems.length || 0);

  return (
    <div className="min-h-screen bg-slate-100 pb-24 text-slate-900">
      {/* Top App Bar (Light Factory Header) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-xs font-extrabold text-sky-400">
                VA
              </span>
              <h1 className="truncate text-sm font-extrabold text-slate-900">
                VinAlpha In 3D
              </h1>
              {factory?.fetchedAt && (
                <span className="hidden rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 sm:inline">
                  {factory.fetchedAt.split(" ")[1] || factory.fetchedAt}
                </span>
              )}
            </div>
            <div className="truncate text-[11px] font-medium text-slate-500">
              {user.tenNv} ({user.maNv}) • {user.vaiTro}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void syncFactory(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 shadow-sm active:bg-slate-50"
              title="Đồng bộ Google Sheets"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncing ? "animate-spin text-blue-600" : ""}`}
              />
              <span className="hidden sm:inline">Đồng bộ</span>
            </button>

            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-bold text-white shadow-sm active:bg-blue-700"
            >
              <QrCode className="h-4 w-4" />
              <span>Quét QR</span>
            </button>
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

        {activeTab === "dashboard" && (
          <DashboardTab
            stats={factory?.stats || null}
            onOpenQr={() => setQrOpen(true)}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === "machines" && (
          <MachinesTab
            machines={factory?.machines || []}
            printOptionsByCluster={factory?.printOptionsByCluster}
            initialFilterStatus={initialMachineFilterStatus}
            selectedMachine={selectedMachine}
            canFix={factory?.permissions.canTech}
            canManage={factory?.permissions.canManage}
            currentUserMaNv={user.maNv}
            onSelectMachine={setSelectedMachine}
            onOpenQr={() => setQrOpen(true)}
            onRefresh={() => syncFactory(true)}
          />
        )}

        {activeTab === "handover" && (
          <HandoverTab
            subTab={handoverSubTab}
            onChangeSubTab={setHandoverSubTab}
            bgItems={factory?.handoverItems || []}
            reprintItems={factory?.reprintRequests || []}
            completedFiles={factory?.completedFiles || []}
            sliceItems={factory?.slicingItems || []}
            canManageReprint={Boolean(factory?.permissions.canManage)}
            canSlice={Boolean(factory?.permissions.canSlice)}
            prefillReprint={prefillReprint}
            onClearPrefill={() => setPrefillReprint(null)}
            onAfterMutate={() => syncFactory(true)}
          />
        )}

        {activeTab === "search" && (
          <SearchTab
            projectFiles={factory?.projectFiles || []}
            projectNames={factory?.projectNames || []}
            canManage={Boolean(factory?.permissions.canManage)}
            canSlice={Boolean(factory?.permissions.canSlice)}
            onTriggerReprint={(prefill) => {
              setPrefillReprint(prefill);
              setHandoverSubTab("reprint");
              setActiveTab("handover");
            }}
            onAfterMutate={() => syncFactory(true)}
          />
        )}

        {activeTab === "admin" && (
          <AdminTab
            user={user}
            subTab={adminSubTab}
            onChangeSubTab={setAdminSubTab}
            errorItems={factory?.errorItems || []}
            canFix={Boolean(factory?.permissions.canTech)}
            materials={factory?.materials || []}
            transactions={factory?.transactions || []}
            projectNames={factory?.projectNames || []}
            machineNames={factory?.machineNames || []}
            accounts={factory?.accounts || []}
            unactivatedStaff={factory?.unactivatedStaff || []}
            canManage={Boolean(factory?.permissions.canManage)}
            roles={factory?.roles || []}
            allocations={factory?.allocations || []}
            onLoggedOut={() => {
              setUser(null);
              setFactory(null);
              try {
                localStorage.removeItem(CACHE_KEY);
              } catch {}
            }}
            onAfterMutate={() => syncFactory(true)}
          />
        )}
      </main>

      {/* Bottom 5-Tab Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto grid max-w-2xl grid-cols-5 px-2 py-1.5">
          {[
            { key: "dashboard" as MainTab, label: "Tổng quan", icon: LayoutDashboard, badge: 0 },
            { key: "machines" as MainTab, label: "Máy in", icon: Cpu, badge: 0 },
            {
              key: "handover" as MainTab,
              label: "Bàn giao",
              icon: ArrowLeftRight,
              badge: handoverAlertCount,
            },
            { key: "search" as MainTab, label: "Tra cứu", icon: Search, badge: 0 },
            { key: "admin" as MainTab, label: "Quản trị", icon: Settings, badge: adminAlertCount },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  if (item.key === "machines") {
                    setInitialMachineFilterStatus("");
                  }
                  setActiveTab(item.key);
                }}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold transition ${
                  active ? "text-blue-600" : "text-slate-500"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="absolute right-3 top-0.5 rounded-full bg-red-600 px-1.5 text-[10px] font-extrabold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* QR Scanner Modal */}
      <QrScannerModal
        open={qrOpen}
        machines={factory?.machines}
        onClose={() => setQrOpen(false)}
        onMachineFound={(machine) => {
          setQrOpen(false);
          setSelectedMachine(machine);
          setActiveTab("machines");
        }}
      />
    </div>
  );
}
