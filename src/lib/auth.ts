import {
  isPostProcessHeadRole,
  isPostProcessMemberRole,
  POST_PROCESS_HEAD_ROLE,
  POST_PROCESS_MEMBER_ROLE,
} from "./team-rules";
export { isPostProcessLeadRole } from "./team-rules";
import crypto from "crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "vinalpha_session";
const SESSION_TTL_SEC = 60 * 60 * 24 * 30; // 30 days

export interface SessionUser {
  maNv: string;
  tenNv: string;
  vaiTro: string;
  chucVu?: string;
  exp: number;
}

function getSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    "vinalpha-default-secret-please-set-AUTH_SECRET-env"
  );
}

export function hashPin(pin: string, salt?: string): string {
  const actualSalt = salt || crypto.randomBytes(8).toString("hex");
  const digest = crypto
    .createHash("sha256")
    .update(`${actualSalt}:${pin}:${getSecret()}`)
    .digest("hex");
  return `${actualSalt}$${digest}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes("$")) return false;
  const [salt, expectedDigest] = storedHash.split("$");
  if (!salt || !expectedDigest) return false;
  const actual = hashPin(pin, salt).split("$")[1];
  try {
    return crypto.timingSafeEqual(
      Buffer.from(actual, "hex"),
      Buffer.from(expectedDigest, "hex")
    );
  } catch {
    return false;
  }
}

export function signSessionToken(user: Omit<SessionUser, "exp">): string {
  const payload: SessionUser = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
  };
  const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(b64)
    .digest("base64url");
  return `${b64}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionUser | null {
  if (!token || !token.includes(".")) return null;
  const [b64, sig] = token.split(".");
  if (!b64 || !sig) return null;
  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(b64)
    .digest("base64url");
  try {
    if (
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))
    ) {
      return null;
    }
    const parsed = JSON.parse(
      Buffer.from(b64, "base64url").toString("utf8")
    ) as SessionUser;
    if (!parsed.maNv || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getCurrentUser(options?: { allowPostProcessAccess?: boolean }): SessionUser | null {
  const cookieStore = cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const user = verifySessionToken(raw);
  if (user && (isPostProcessHeadRole(user.vaiTro) || isPostProcessMemberRole(user.vaiTro)) && !options?.allowPostProcessAccess) {
    return null;
  }
  return user;
}

// Column J is administered in the account sheet, never through a role request.
// Bind the grant to the employee number so a copied cell cannot grant another user access.
export function hasFullAccessGrant(row: string[]): boolean {
  const id = row[0]?.trim();
  return Boolean(id && row[9]?.trim() === `Toàn quyền: ${id}`);
}

export function effectiveAccountRole(row: string[]): string {
  if (row[4]?.trim() !== "Hoạt động") return "";
  const title = row[2]?.trim() || "Nhân viên vận hành";
  return hasFullAccessGrant(row) && !isTopBossRole(title) ? "Quản lý" : title;
}

export function isManagerRole(vaiTro: string): boolean {
  return [
    "Trưởng Bộ phận In 3D",
    "Quản lý",
    "TBP",
    "Trưởng bộ phận",
    "Trưởng ca",
  ].includes(vaiTro.trim());
}

export function isTopBossRole(vaiTro: string): boolean {
  return [
    "Trưởng Bộ phận In 3D",
    "Quản lý",
    "TBP",
    "Trưởng bộ phận",
  ].includes(vaiTro.trim());
}

export function isSlicerRole(vaiTro: string): boolean {
  return vaiTro.trim() === "Kỹ sư slicing" || isManagerRole(vaiTro);
}

export function isTechRole(vaiTro: string): boolean {
  return (
    vaiTro.includes("bảo trì") ||
    vaiTro.trim() === "Bảo trì" ||
    isManagerRole(vaiTro)
  );
}

export const ROLE_OPTIONS = [
  "Nhân viên vận hành",
  "Trưởng ca",
  "Trưởng nhóm Hậu kỳ",
  POST_PROCESS_HEAD_ROLE,
  POST_PROCESS_MEMBER_ROLE,
  "Kỹ sư slicing",
  "Chuyên viên bảo trì và bảo dưỡng",
  "Trưởng Bộ phận In 3D",
  "Quản lý",
];
