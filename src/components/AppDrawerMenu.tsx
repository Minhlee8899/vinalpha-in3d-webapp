"use client";

import {
  AlertTriangle,
  BarChart3,
  CheckSquare,
  ClipboardList,
  Cpu,
  FolderKanban,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Scissors,
  Search,
  Settings,
  ShieldAlert,
  Sliders,
  Sparkles,
  Users,
  Wrench,
  X,
} from "lucide-react";
import type { AuthUser } from "./AuthGate";

export type AppViewRoute =
  | "dashboard"
  | "ai"
  | "clusters"
  | "handover"
  | "reprint"
  | "slicing"
  | "errors"
  | "maintenance"
  | "search"
  | "projects"
  | "allocations"
  | "unallocated"
  | "map"
  | "running"
  | "reports"
  | "report_projects"
  | "report_errors"
  | "qr_list"
  | "stock"
  | "inventory_tx"
  | "audit"
  | "post_process"
  | "teams"
  | "accounts"
  | "settings";

interface AppDrawerMenuProps {
  open: boolean;
  activeRoute: AppViewRoute;
  user: AuthUser;
  isPostProcessLead?: boolean;
  isPostProcessHead?: boolean;
  isPostProcessMember?: boolean;
  canManagePostProcess?: boolean;
  counts: {
    handover: number;
    slicing: number;
    errors: number;
    maintenance: number;
    reprint: number;
    lowStock: number;
    pendingAccounts: number;
    unallocated: number;
    printing: number;
    aiAlerts?: number;
  };
  onClose: () => void;
  onSelectRoute: (route: AppViewRoute) => void;
  onOpenQr?: () => void;
  onLogout: () => void;
}

export function AppDrawerMenu({
  open,
  activeRoute,
  user,
  isPostProcessLead = false,
  isPostProcessHead = false,
  isPostProcessMember = false,
  canManagePostProcess = false,
  counts,
  onClose,
  onSelectRoute,
  onOpenQr,
  onLogout,
}: AppDrawerMenuProps) {
  if (!open) return null;

  const sections: Array<{
    title: string;
    items: Array<{
      route: AppViewRoute;
      label: string;
      icon: typeof LayoutDashboard;
      badge?: number;
      badgeColor?: string;
    }>;
  }> = isPostProcessHead
    ? [{
        title: "Hậu kỳ",
        items: [{ route: "post_process", label: "Hậu kỳ", icon: FolderKanban }],
      }]
    : isPostProcessMember
    ? [{
        title: "Hậu kỳ",
        items: [{ route: "projects", label: "Tiến độ tượng của tổ", icon: FolderKanban }],
      }]
    : isPostProcessLead
    ? [
        {
          title: "Trưởng nhóm Hậu kỳ",
          items: [
            {
              route: "handover",
              label: "Bàn giao Hậu kỳ",
              icon: CheckSquare,
              badge: counts.handover,
              badgeColor: "bg-indigo-600 text-white",
            },
            {
              route: "projects",
              label: "Tiến độ Tượng phụ trách",
              icon: FolderKanban,
            },
          ],
        },
      ]
    : [
    {
      title: "Vận hành chính",
      items: [
        { route: "dashboard", label: "Dashboard", icon: LayoutDashboard },
        {
          route: "ai",
          label: "Trợ lý AI Xưởng",
          icon: Sparkles,
          badge: counts.aiAlerts || 0,
          badgeColor: "bg-violet-600 text-white",
        },
        { route: "clusters", label: "Chọn Cụm", icon: Cpu },
        {
          route: "handover",
          label: "Bàn giao",
          icon: CheckSquare,
          badge: counts.handover,
          badgeColor: "bg-orange-600 text-white",
        },
        {
          route: "slicing",
          label: "File cần cắt",
          icon: Scissors,
          badge: counts.slicing,
          badgeColor: "bg-purple-600 text-white",
        },
        {
          route: "reprint",
          label: "In bù Sau BG",
          icon: RefreshCw,
          badge: counts.reprint,
          badgeColor: "bg-sky-600 text-white",
        },
        {
          route: "errors",
          label: "Máy lỗi",
          icon: AlertTriangle,
          badge: counts.errors,
          badgeColor: "bg-red-600 text-white",
        },
        {
          route: "maintenance",
          label: "Bảo trì / Bảo dưỡng",
          icon: Wrench,
          badge: counts.maintenance,
          badgeColor: "bg-amber-600 text-white",
        },
        { route: "search", label: "Tra cứu", icon: Search },
      ],
    },
    {
      title: "Dự án & Phân bổ",
      items: [
        { route: "projects", label: "Dự án", icon: FolderKanban },
        { route: "allocations", label: "Phân bổ Cụm máy", icon: Layers },
        {
          route: "unallocated",
          label: "Cụm chờ gán máy",
          icon: Sliders,
          badge: counts.unallocated,
          badgeColor: "bg-amber-600 text-white",
        },
        { route: "teams", label: "Chia Tổ đội (Nhân viên)", icon: Users },
        ...(canManagePostProcess
          ? [{ route: "post_process" as const, label: "Hậu kỳ", icon: Users }]
          : []),
      ],
    },
    {
      title: "Xưởng & Báo cáo",
      items: [
        { route: "map", label: "Sơ đồ 154 Máy", icon: MapPin },
        {
          route: "running",
          label: "Máy đang vận hành",
          icon: Printer,
          badge: counts.printing,
          badgeColor: "bg-blue-600 text-white",
        },
        { route: "reports", label: "Báo cáo (Ngày & Ca)", icon: BarChart3 },
        { route: "report_projects", label: "Báo cáo Dự án", icon: BarChart3 },
        { route: "report_errors", label: "Báo cáo Nhóm lỗi", icon: ShieldAlert },
        { route: "qr_list", label: "Tem QR 154 Máy", icon: QrCode },
      ],
    },
    {
      title: "Kho & Hệ thống",
      items: [
        {
          route: "stock",
          label: "Kho vật tư",
          icon: Package,
          badge: counts.lowStock,
          badgeColor: "bg-red-600 text-white",
        },
        {
          route: "inventory_tx",
          label: "Lấy nhựa & Phiếu Kho",
          icon: Receipt,
        },
        { route: "audit", label: "Sổ cái Biến động", icon: ClipboardList },
        {
          route: "accounts",
          label: "Nhân viên & Chia Tổ",
          icon: Users,
          badge: counts.pendingAccounts,
          badgeColor: "bg-red-600 text-white",
        },
        { route: "settings", label: "Settings", icon: Settings },
      ],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex bg-slate-950/50 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-[290px] max-w-[84vw] flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 bg-slate-900 px-4 py-4 text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icon-192.png"
                alt="VinAlpha"
                className="h-8 w-8 rounded-lg bg-white p-0.5 shadow-sm"
              />
              <span className="text-sm font-extrabold">VinAlpha In 3D</span>
            </div>
            <div className="mt-2 truncate text-xs font-bold text-white">
              {user.tenNv} ({user.maNv})
            </div>
            <div className="truncate text-[11px] font-semibold text-sky-300">
              {user.vaiTro}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 p-1.5 text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Menu List */}
        <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-4">
          {!isPostProcessLead && !isPostProcessHead && !isPostProcessMember && onOpenQr && (
            <div className="px-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenQr();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-xs font-extrabold text-white shadow-sm active:bg-blue-700"
              >
                <QrCode className="h-4 w-4" />
                Quét QR Máy
              </button>
            </div>
          )}
          {sections.map((sec) => (
            <div key={sec.title}>
              <div className="mb-1 px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                {sec.title}
              </div>
              <div className="space-y-0.5">
                {sec.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeRoute === item.route;
                  return (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => {
                        onSelectRoute(item.route);
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-bold transition ${
                        active
                          ? "bg-blue-50 text-blue-700"
                          : "text-slate-700 hover:bg-slate-50 active:bg-slate-100"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon
                          className={`h-4 w-4 ${
                            active ? "text-blue-600" : "text-slate-500"
                          }`}
                        />
                        <span>{item.label}</span>
                      </span>
                      {item.badge && item.badge > 0 ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            item.badgeColor || "bg-slate-200 text-slate-800"
                          }`}
                        >
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Footer Logout */}
        <div className="border-t border-slate-200 p-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-2.5 text-xs font-bold text-red-700 active:bg-red-100"
          >
            <LogOut className="h-4 w-4" />
            Đăng xuất tài khoản
          </button>
        </div>
      </aside>
    </div>
  );
}
