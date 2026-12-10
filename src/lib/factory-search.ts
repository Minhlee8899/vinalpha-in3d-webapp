import type { ProjectRow } from "./factory";

export interface FactorySearch {
  catalog?: boolean;
  project?: string;
  cluster?: string;
  status?: string;
  term?: string;
  page?: number;
  edit?: boolean;
}

export interface SearchProjectSummary {
  duAn: string;
  total: number;
  clusterCount: number;
  ht: number;
  pctHt: number;
  photosCount: number;
}

export const SEARCH_PAGE_SIZE = 25;

export function selectSearchData(files: ProjectRow[], search: FactorySearch) {
  const projectFiles = search.project ? files.filter((file) => file.duAn === search.project) : [];
  const term = search.term?.trim().toLocaleLowerCase("vi");
  const list = Boolean(term || (search.project && search.status));
  const matches = list ? (search.project ? projectFiles : files).filter((file) =>
    (!search.cluster || file.cumChiTiet === search.cluster) &&
    (!search.status || search.status === "ALL" || (file.trangThai || "Chưa rõ") === search.status) &&
    (!term || [file.duAn, file.cumChiTiet, file.tenFile, file.mayIn]
      .join(" ").toLocaleLowerCase("vi").includes(term))
  ) : [];
  const page = Math.min(search.page || 1, Math.max(1, Math.ceil(matches.length / SEARCH_PAGE_SIZE)));
  const offset = (page - 1) * SEARCH_PAGE_SIZE;
  const summaries = new Map<string, { total: number; ht: number; photosCount: number; clusters: Set<string> }>();
  if (search.catalog) {
    for (const file of files) {
      if (!file.duAn) continue;
      const group = summaries.get(file.duAn) ?? { total: 0, ht: 0, photosCount: 0, clusters: new Set<string>() };
      if (file.cumChiTiet) group.clusters.add(file.cumChiTiet);
      if (file.tenFile) {
        group.total++;
        if (file.trangThai === "Hoàn thành") group.ht++;
        if (file.photos?.length || file.anhMau || file.anhBienBan || file.anhFileCat) group.photosCount++;
      }
      summaries.set(file.duAn, group);
    }
  }

  return {
    searchPage: page,
    searchTotal: matches.length,
    searchFiles: list ? matches.slice(offset, offset + SEARCH_PAGE_SIZE) : projectFiles,
    searchClusters: Array.from(new Set(projectFiles.map((file) => file.cumChiTiet).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, "vi")),
    searchProjects: Array.from(summaries, ([duAn, { total, ht, photosCount, clusters }]): SearchProjectSummary => ({
      duAn, total, ht, photosCount, clusterCount: clusters.size,
      pctHt: total ? Math.round(ht * 100 / total) : 0,
    })).sort((a, b) => a.duAn.localeCompare(b.duAn, "vi")),
  };
}
