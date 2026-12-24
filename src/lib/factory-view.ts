import type { AppViewRoute } from "@/components/AppDrawerMenu";
import type { ReportSubTab } from "@/components/ReportsView";
import type { buildFactoryBootstrap } from "./factory";
import { selectSearchData, type FactorySearch } from "./factory-search";

type FactoryData = Awaited<ReturnType<typeof buildFactoryBootstrap>>;

const viewFields = {
  dashboard: ["aiAlertsEnabled"],
  ai: ["aiInsights", "machines"],
  clusters: ["machines"],
  map: ["machines"],
  running: ["machines"],
  qr_list: ["machines"],
  handover: ["handoverItems", "receivedHandoverItems", "allocations"],
  reprint: ["reprintRequests", "completedFiles"],
  slicing: ["slicingItems", "projectFiles", "projectNames", "materials", "allocations", "teams", "accounts"],
  projects: ["projectFiles", "projectNames", "materials", "allocations", "teams", "accounts", "clusterPlasticBalances"],
  search: ["projectFiles", "projectNames", "materials", "allocations", "teams", "accounts", "clusterPlasticBalances"],
  post_process: ["projectFiles", "allocations", "postProcessManagement"],
  reports: [],
  report_projects: [],
  report_errors: [],
  errors: ["errorItems", "materials"],
  maintenance: ["errorItems", "materials"],
  stock: ["materials", "projectPlasticPools", "clusterPlasticBalances", "dailyPlasticDays"],
  inventory_tx: ["materials", "transactions", "projectNames", "machineNames", "projectFiles", "projectPlasticPools", "clusterPlasticBalances", "dailyPlasticDays"],
  allocations: ["allocations", "projectNames", "projectFiles", "teams", "accounts", "clusterPlasticBalances"],
  unallocated: ["allocations", "projectFiles", "teams", "accounts"],
  accounts: ["accounts", "unactivatedStaff", "roles", "teams"],
  teams: ["accounts", "unactivatedStaff", "roles", "teams"],
  audit: [],
  settings: [],
} as const satisfies Record<AppViewRoute, readonly (keyof FactoryData)[]>;

export function isFactoryView(view: string): view is AppViewRoute {
  return Object.prototype.hasOwnProperty.call(viewFields, view);
}

export function selectFactoryView(
  data: FactoryData,
  view: AppViewRoute,
  options: {
    report?: string | null;
    reportDays?: number;
    search?: FactorySearch;
    machineId?: string | null;
    statue?: boolean;
    statueProject?: string;
    statueCluster?: string;
    qr?: boolean;
  }
) {
  const fields = new Set<keyof FactoryData>(viewFields[view]);
  const report: ReportSubTab | undefined = view === "report_projects" ? "projects" :
    view === "report_errors" ? "errors" :
    view === "reports" ? (options.report === "stock" ? "stock" : "daily") : undefined;

  if (report === "daily") fields.add("dailyReports");
  if (report === "stock") {
    fields.add("materials");
    fields.add("dailyPlasticDays");
    fields.add("clusterPlasticBalances");
  }

  if (options.machineId) {
    fields.add("printOptionsByCluster");
    fields.add("projectNames");
    fields.add("projectFiles");
    fields.add("allocations");
    fields.add("clusterPlasticBalances");
    fields.add("aiAlertsEnabled");
    if (data.aiAlertsEnabled) fields.add("aiInsights");
  }
  if (options.statue) {
    fields.add("projectFiles");
    fields.add("clusterPlasticBalances");
  }
  if (view === "dashboard" && data.aiAlertsEnabled) fields.add("aiInsights");

  const { projects, clusterOverview, errorGroups, ...summary } = data.stats;
  const allocated = new Set(data.allocations.map((item) => JSON.stringify([item.duAn, item.cumChiTiet])));
  const unallocated = new Set<string>();
  for (const file of data.projectFiles) {
    const key = JSON.stringify([file.duAn, file.cumChiTiet]);
    if (file.duAn && file.cumChiTiet && !allocated.has(key)) unallocated.add(key);
  }
  const search = view === "search" ? options.search : undefined;
  const searchData = search ? selectSearchData(data.projectFiles, search) : undefined;
  const editSearch = search?.edit && (data.permissions.isBoss || data.permissions.canSlice);
  const scopedStatue = (search || report) && options.statue && options.statueProject && options.statueCluster;
  if (search && !editSearch) {
    for (const field of viewFields.search) fields.delete(field);
    if (options.machineId) {
      fields.add("projectNames");
      fields.add("projectFiles");
      fields.add("allocations");
    }
    if (options.statue) fields.add("projectFiles");
    if (search.project || options.statue || options.machineId) fields.add("clusterPlasticBalances");
    if (search.term || search.status) fields.add("allocations");
  }
  const detail = Object.fromEntries([...fields].map((field) => [field, data[field]]));
  if (options.reportDays && report === "daily") {
    detail.dailyReports = data.dailyReports.slice(0, options.reportDays);
  }
  if (options.reportDays && report === "stock") {
    detail.dailyPlasticDays = data.dailyPlasticDays.slice(0, options.reportDays);
  }
  if (searchData && fields.has("allocations") && !editSearch && !options.machineId) {
    const visible = new Set(searchData.searchFiles.map((file) => JSON.stringify([file.duAn, file.cumChiTiet])));
    detail.allocations = data.allocations.filter((item) => visible.has(JSON.stringify([item.duAn, item.cumChiTiet])));
  }
  if (scopedStatue && !editSearch && !options.machineId) {
    detail.projectFiles = data.projectFiles.filter((file) =>
      file.duAn === options.statueProject && file.cumChiTiet === options.statueCluster);
  }
  if (search && search.project && fields.has("clusterPlasticBalances") && !editSearch && !options.machineId) {
    detail.clusterPlasticBalances = data.clusterPlasticBalances.filter((balance) =>
      balance.duAn === search.project || (scopedStatue && balance.duAn === options.statueProject &&
        balance.cumChiTiet === options.statueCluster));
  }
  const restrictedProgress = view === "projects" &&
    (data.teamContext.isPostProcessLead || data.teamContext.isPostProcessMember);
  const visibleMachines = fields.has("machines") || options.qr ? data.machines :
    options.machineId ? data.machines.filter((machine) => machine.id === options.machineId) : undefined;

  return {
    ...detail,
    ...searchData,
    user: data.user,
    permissions: data.permissions,
    teamContext: data.teamContext,
    canManagePostProcess: Boolean(data.postProcessManagement),
    fetchedAt: data.fetchedAt,
    counts: {
      handover: data.handoverItems.length,
      hauKyWaiting: data.handoverItems.filter((item) => item.trangThai === "Chờ Hậu kỳ nhận").length,
      pendingAccounts: data.accounts.filter((account) => account.trangThai === "Chờ duyệt").length,
      slicing: data.slicingItems.length,
      unallocated: unallocated.size,
      aiAlerts: data.aiAlertsEnabled
        ? (data.aiInsights?.summaryStats.criticalMachineCount || 0) + (data.aiInsights?.summaryStats.plasticAlertCount || 0)
        : 0,
    },
    stats: {
      ...summary,
      projects: view === "dashboard" || report === "projects" || (view === "search" && !search) ||
        (view === "projects" && !restrictedProgress) ? projects :
        scopedStatue ? projects.filter((project) => project.duAn === options.statueProject) :
        search?.project ? projects.filter((project) => project.duAn === search.project) :
        options.statue ? projects : [],
      clusterOverview: view === "dashboard" || view === "clusters" || report === "errors" ? clusterOverview : undefined,
      errorGroups: view === "dashboard" || report === "errors" ? errorGroups : undefined,
    },
    machines: visibleMachines?.map((machine) => machine.id === options.machineId
      ? machine
      : { ...machine, recentRuns: [] }),
  };
}
