"use client";

import {
  CheckSquare,
  FolderKanban,
  Layers,
  LogOut,
  Package,
  RefreshCw,
  Scissors,
  Settings,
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
  counts,
  onClose,
  onSelectRoute,
  onLogout,
}: AppDrawerMenuProps) {
  if (!open) return null;

  const sections: Array<{
    title: string;
    items: Array<{
      route: AppViewRoute;
      matchRoutes?: AppViewRoute[];
      label: string;
      icon: typeof FolderKanban;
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
      title: "Sản xuất & Xử lý",
      items: [
        { route: "projects", label: "Dự án", icon: FolderKanban },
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
          route: "maintenance",
          label: "Bảo trì / Bảo dưỡng",
          icon: Wrench,
          badge: counts.maintenance,
          badgeColor: "bg-amber-600 text-white",
        },
      ],
    },
    {
      title: "Kho & Quản lý",
      items: [
        {
          route: "inventory_tx",
          matchRoutes: ["inventory_tx", "stock"],
          label: "Kho nhựa & Vật tư",
          icon: Package,
          badge: counts.lowStock,
          badgeColor: "bg-red-600 text-white",
        },
        {
          route: "allocations",
          matchRoutes: ["allocations", "unallocated"],
          label: "Phân bổ Cụm máy",
          icon: Layers,
          badge: counts.unallocated,
          badgeColor: "bg-amber-600 text-white",
        },
        {
          route: "accounts",
          matchRoutes: ["accounts", "teams"],
          label: "Nhân viên & Chia Tổ",
          icon: Users,
          badge: counts.pendingAccounts,
          badgeColor: "bg-red-600 text-white",
        },
        { route: "settings", label: "Cài đặt", icon: Settings },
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
          {sections.map((sec) => (
            <div key={sec.title}>
              <div className="mb-1 px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                {sec.title}
              </div>
              <div className="space-y-0.5">
                {sec.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.matchRoutes
                    ? item.matchRoutes.includes(activeRoute)
                    : activeRoute === item.route;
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
