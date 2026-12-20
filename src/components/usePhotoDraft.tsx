"use client";

import { useEffect, useState, type SetStateAction } from "react";

const prefix = "vin:photo:1:";
const lifetime = 12 * 60 * 60 * 1000;
const owner = (id: string) => prefix + encodeURIComponent(id) + ":";

// sessionStorage survives reloads without sharing edits between open tabs.
export function forgetPhotoDrafts() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (!key.startsWith(prefix)) continue;
      sessionStorage.removeItem(key);
    }
  } catch { /* Private browsing may disable storage. */ }
}

// The dashboard only needs the last machine reference, never the form contents.
export function ResumeMachineDraft({ user }: { user: string }) {
  const [last, setLast] = useState<{ machine: string; expires: number } | null>(null);
  useEffect(() => {
    try {
      let latest = null;
      const start = owner(user);
      for (const key of Object.keys(sessionStorage)) {
        if (!key.startsWith(start)) continue;
        try {
          const saved = JSON.parse(sessionStorage.getItem(key) || "null");
          if (!(saved?.expires > Date.now())) { sessionStorage.removeItem(key); continue; }
          const scope = key.slice(start.length);
          if (!scope.startsWith("[")) continue;
          const [kind, machine] = JSON.parse(scope);
          if (kind !== "machine" || !machine || (latest && saved.expires <= latest.expires)) continue;
          if (!Object.entries(saved.data).some(([field, value]) => field !== "mode" && value)) continue;
          latest = { machine: String(machine), expires: Number(saved.expires) };
        } catch { /* Ignore a damaged draft. */ }
      }
      setLast(latest);
    } catch {}
  }, [user]);
  if (!last) return null;
  return <a href={`?machine=${encodeURIComponent(last.machine)}`}
    className="mx-3 mt-3 flex justify-between rounded-xl bg-sky-100 px-3 py-3 text-sm font-semibold text-sky-900">
    <span>Nháp gần nhất · {last.machine}</span><span>Mở máy →</span>
  </a>;
}

type Fields = Record<string, string | Record<string, string>>;
function load<T extends Fields>(key: string, initial: T) {
  let data = initial;
  let restored = false;
  try {
    const saved = key && JSON.parse(sessionStorage.getItem(key) || "null");
    if (saved?.expires > Date.now() && saved.data && Object.entries(initial).every(([k, v]) => {
      const entry = saved.data[k];
      return typeof v === "string" ? typeof entry === "string" :
        entry && typeof entry === "object" && !Array.isArray(entry) &&
        Object.values(entry).every(x => typeof x === "string");
    })) {
      data = saved.data;
      restored = true;
    }
  } catch {}
  return { key, data, restored, dirty: false };
}

export function usePhotoDraft<T extends Fields>(user: string | undefined, scope: string, initial: T) {
  const key = user && scope ? owner(user) + scope : "";
  const [state, set] = useState(() => load(key, initial));
  const [failed, setFailed] = useState(false);
  if (state.key !== key) {
    set(load(key, initial));
    setFailed(false);
  }

  useEffect(() => {
    if (!state.key || !state.dirty) return;
    try {
      if (Object.values(state.data).every(value => typeof value === "object" && !Object.keys(value).length)) {
        sessionStorage.removeItem(state.key);
        return;
      }
      sessionStorage.setItem(state.key, JSON.stringify({ data: state.data, expires: Date.now() + lifetime }));
      setFailed(false);
    } catch { setFailed(true); }
  }, [state]);

  function field<K extends keyof T>(name: K) {
    const update = (value: SetStateAction<T[K]>) => set(prev => {
      if (prev.key !== key) return prev;
      const next = typeof value === "function" ? value(prev.data[name]) : value;
      if (next === prev.data[name]) return prev;
      return { ...prev, dirty: true, data: { ...prev.data, [name]: next } };
    });
    return [state.data[name], update] as const;
  }

  function clear() {
    try { if (key) sessionStorage.removeItem(key); } catch {}
    set(prev => prev.key === key ? { key, data: initial, dirty: false, restored: false } : prev);
    setFailed(false);
  }

  const notice = state.dirty || state.restored ? (
    <div className="my-2 flex items-center justify-between gap-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900">
      <span role="status">{failed ? "Không lưu được nháp trên thiết bị này." :
        state.restored && !state.dirty ? "Đã khôi phục nháp. Kiểm tra trước khi gửi." :
        "Đã lưu nháp trong thẻ này · 12 giờ"}</span>
      <button type="button" className="shrink-0 font-bold underline" onClick={() => {
        if (window.confirm("Xóa bản nháp này?")) clear();
      }}>Xóa nháp</button>
    </div>
  ) : null;
  return { field, clear, notice, restored: state.restored, failed };
}
