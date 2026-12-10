import { randomUUID } from "node:crypto";
import {
  isPostProcessLeadRole,
  isPostProcessMemberRole,
  type PostProcessTeam,
} from "./team-rules";
import {
  appendRow,
  batchUpdateCells,
  ensureTabExists,
  ensureTabMinColumns,
  getTabRows,
  getVnNowParts,
} from "./sheets";

const TAB = "Tổ Hậu kỳ";
const HEADERS = ["Mã tổ", "Tên tổ", "Mã trưởng nhóm", "Cập nhật lúc", "Thành viên (Mã NV)"];

function listActiveStaff(rows: string[][], matchesRole: (role: string) => boolean) {
  return rows
    .slice(1)
    .filter((row) => row[0]?.trim() && row[4]?.trim() === "Hoạt động" && matchesRole(row[2] || ""))
    .map((row) => ({ id: row[0].trim(), name: (row[1] || row[0]).trim() }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

export function getPostProcessLeads(rows: string[][]) {
  return listActiveStaff(rows, isPostProcessLeadRole);
}

export function getPostProcessMembers(rows: string[][]) {
  return listActiveStaff(rows, isPostProcessMemberRole);
}

function parseMemberIds(cell = "") {
  return [...new Set(cell.split(/[,;\n]+/).map((id) => id.trim()).filter(Boolean))];
}

export async function loadPostProcessTeams(fresh = false): Promise<PostProcessTeam[]> {
  let rows: string[][];
  try {
    rows = await getTabRows(TAB, fresh);
  } catch (error) {
    // Existing installations have no team sheet until the first team is saved.
    if (error instanceof Error && /unable to parse range/i.test(error.message) && error.message.includes(TAB)) {
      return [];
    }
    throw error;
  }
  return rows.slice(1).flatMap((row) => {
    const [id, name, leadId = ""] = row.map((value) => value.trim());
    return id && name ? [{ id, name, leadId, memberIds: parseMemberIds(row[4]) }] : [];
  });
}

export async function savePostProcessTeam(
  draft: Omit<PostProcessTeam, "memberIds"> & { memberIds?: string[] },
  activeMemberIds: ReadonlySet<string>
) {
  await ensureTabExists(TAB, HEADERS);
  await ensureTabMinColumns(TAB, HEADERS.length, [
    { colLetter: "E", colIndex0: 4, title: HEADERS[4] },
  ]);
  const rows = await getTabRows(TAB, true);
  const { id, name, leadId } = draft;
  const index = id ? rows.findIndex((row, i) => i > 0 && row[0] === id) : -1;
  if (id && index === -1) return { error: "Không tìm thấy tổ Hậu kỳ", status: 404 } as const;
  if (rows.some((row, i) => i > 0 && i !== index && row[1]?.trim().toLowerCase() === name.toLowerCase())) {
    return { error: "Tên tổ Hậu kỳ đã được sử dụng", status: 409 } as const;
  }

  const previousMembers = parseMemberIds(rows[index]?.[4]);
  const memberIds = draft.memberIds ?? previousMembers;
  if (memberIds.some((id) => !activeMemberIds.has(id) && !previousMembers.includes(id))) {
    return { error: "Chỉ thêm được tài khoản Nhân viên Hậu kỳ đang hoạt động", status: 400 } as const;
  }
  const team = { id: id || `HK-${randomUUID()}`, name, leadId, memberIds };
  const values = [team.id, team.name, team.leadId, getVnNowParts().dateTimeStr, team.memberIds.join(", ")];
  if (index === -1) {
    await appendRow(TAB, values);
  } else {
    await batchUpdateCells([{ range: `'${TAB}'!A${index + 1}:E${index + 1}`, values: [values] }], [TAB]);
  }
  return { team } as const;
}
