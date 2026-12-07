"use client";

import { useCallback, useEffect, useState } from "react";
import {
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
import { HandoverTab } from "@/components/HandoverTab";
import { SearchTab } from "@/components/SearchTab";
import { AdminTab, type AdminSubTab } from "@/components/AdminTab";
import type { MachineInfo } from "@/lib/factory";

type MainTab = "dashboard" | "machines" | "handover" | "search" | "admin";

export default function HomePage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);

  const [activeTab, setActiveTab] = useState<MainTab>("dashboard");
  const [handoverSubTab, setHandoverSubTab] = useState<"bg" | "reprint" | "slice">("bg");
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>("errors");

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [machines, setMachines] = useState<MachineInfo[]>([]);
  const [pendingAccountsCount, setPendingAccountsCount] = useState(0);
  const [selectedMachine, setSelectedMachine] = useState<MachineInfo | null>(null);
  const [initialMachineFilterStatus, setInitialMachineFilterStatus] = useState<string>("");
  const [prefillReprint, setPrefillReprint] = useState<{
    duAn: string;
    cumChiTiet: string;
    tenFile: string;
  } | null>(null);

  const [qrOpen, setQrOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const refreshCore = useCallback(async () => {
    setSyncing(true);
    try {
      const [dashRes, machRes, accRes] = await Promise.all([
        fetch("/api/dashboard", { cache: "no-store" }),
        fetch("/api/machines", { cache: "no-store" }),
        fetch("/api/accounts", { cache: "no-store" }),
      ]);
      if (dashRes.status === 401 || machRes.status === 401) {
        setUser(null);
        return;
      }
      if (dashRes.ok) {
        const d = await dashRes.json();
        setStats(d.stats || null);
      }
      if (machRes.ok) {
        const m = await machRes.json();
        const list: MachineInfo[] = m.machines || [];
        setMachines(list);
        setSelectedMachine((prev) =>
          prev ? list.find((item) => item.id === prev.id) || null : null
        );
      }
      if (accRes.ok) {
        const a = await accRes.json();
        const accs: Array<{ trangThai: string }> = a.accounts || [];
        setPendingAccountsCount(
          accs.filter((x) => x.trangThai === "Chờ duyệt").length
        );
      }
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
    if (user) {
      void refreshCore();
    }
  }, [user, refreshCore]);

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
      if (sub === "errors" || sub === "inventory" || sub === "accounts" || sub === "audit") {
        setAdminSubTab(sub);
      }
      setActiveTab("admin");
    } else {
      setActiveTab(tab);
    }
  }

  if (!authChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        <div className="flex items-center gap-2 text-sm">
          <RefreshCw className="h-4 w-4 animate-spin text-sky-400" />
          Đang khởi động VinAlpha In 3D...
        </div>
      </main>
    );
  }

  if (!user) {
    return <AuthGate onAuthenticated={(u) => setUser(u)} />;
  }

  const adminAlertCount = pendingAccountsCount + (stats?.openErrorsCount || 0);
  const handoverAlertCount =
    (stats?.reprintCount || 0) + (stats?.factoryFileTotals.choBanGiao || 0);

  return (
    <div className="min-h-screen bg-slate-950 pb-24 text-slate-100">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/20 text-xs font-bold text-sky-300 border border-sky-500/30">
                VA
              </span>
              <h1 className="truncate text-sm font-bold text-white">VinAlpha In 3D</h1>
            </div>
            <div className="truncate text-[11px] text-slate-400">
              {user.tenNv} ({user.maNv}) • {user.vaiTro}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshCore()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-2.5 text-xs text-slate-200 hover:bg-slate-800"
              title="Đồng bộ Google Sheets"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin text-sky-400" : ""}`} />
              <span className="hidden sm:inline">Đồng bộ</span>
            </button>

            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-sky-500"
            >
              <QrCode className="h-4 w-4" />
              <span>Quét QR</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl px-4 pt-4">
        {activeTab === "dashboard" && (
          <DashboardTab
            stats={stats}
            onOpenQr={() => setQrOpen(true)}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === "machines" && (
          <MachinesTab
            machines={machines}
            initialFilterStatus={initialMachineFilterStatus}
            selectedMachine={selectedMachine}
            onSelectMachine={setSelectedMachine}
            onOpenQr={() => setQrOpen(true)}
            onRefresh={refreshCore}
          />
        )}

        {activeTab === "handover" && (
          <HandoverTab
            subTab={handoverSubTab}
            onChangeSubTab={setHandoverSubTab}
            prefillReprint={prefillReprint}
            onClearPrefill={() => setPrefillReprint(null)}
            onAfterMutate={refreshCore}
          />
        )}

        {activeTab === "search" && (
          <SearchTab
            onTriggerReprint={(prefill) => {
              setPrefillReprint(prefill);
              setHandoverSubTab("reprint");
              setActiveTab("handover");
            }}
          />
        )}

        {activeTab === "admin" && (
          <AdminTab
            user={user}
            subTab={adminSubTab}
            onChangeSubTab={setAdminSubTab}
            onLoggedOut={() => setUser(null)}
            onAfterMutate={refreshCore}
          />
        )}
      </main>

      {/* Bottom 5-Tab Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-800/90 bg-slate-950/95 backdrop-blur-md">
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
                className={`relative flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition ${
                  active ? "text-sky-400" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="absolute right-3 top-0.5 rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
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
        onClose={() => setQrOpen(false)}
        onMachineFound={(machine) => {
          setQrOpen(false);
          setSelectedMachine(machine);
          setActiveTab("machines");
          void refreshCore();
        }}
      />
    </div>
  );
}
