import { readSheetRanges } from "./sheets";

const tab = "'Kho Ảnh Web'!";
type Photo = { mime: string; buf: Buffer; ext: string };
const cache = new Map<string, Photo>();
const pending = new Map<string, Promise<Photo | null>>();
let index: Map<string, number> | undefined;
let indexTime = 0;
let loadingIndex: Promise<Map<string, number>> | undefined;

async function loadIndex() {
  if (!loadingIndex) {
    loadingIndex = readSheetRanges([tab + "A2:A"]).then(([rows]) => {
      index = new Map(rows.map((row, i) => [row[0]?.trim(), i + 2]));
      indexTime = Date.now();
      return index;
    }).finally(() => { loadingIndex = undefined; });
  }
  return loadingIndex;
}

// Coalesce thumbnails requested together. Never fetch the whole base64 column.
let queue = new Map<string, { resolve: (photo: Photo | null) => void; reject: (error: unknown) => void }>();
async function flush() {
  const batch = queue;
  queue = new Map();
  try {
    const ids = Array.from(batch.keys());
    const rows = !index || ids.some(id => !index?.has(id)) || Date.now() - indexTime > 60000
      ? await loadIndex() : index;
    const found = ids.filter(id => rows.has(id));
    for (let i = 0; i < found.length; i += 20) {
      const group = found.slice(i, i + 20);
      const data = await readSheetRanges(group.map(id => `${tab}A${rows.get(id)}:D${rows.get(id)}`));
      group.forEach((id, j) => {
        const row = data[j][0];
        // A row may have moved since the index was built.
        if (row?.[0]?.trim() !== id) { index = undefined; return; }
        const match = /^data:(image\/([a-zA-Z0-9.+-]+));base64,(.+)$/.exec(row[3]?.trim());
        if (!match) return;
        const photo = { mime: match[1], ext: match[2].toLowerCase().replace("jpeg", "jpg"),
          buf: Buffer.from(match[3], "base64") };
        if (cache.size >= 128) cache.delete(cache.keys().next().value!);
        cache.set(id, photo);
        batch.get(id)!.resolve(photo);
        batch.delete(id);
      });
    }
    for (const { resolve } of batch.values()) resolve(null);
  } catch (error) {
    for (const { reject } of batch.values()) reject(error);
  }
}

export function getWebImage(id: string): Promise<Photo | null> {
  const hit = cache.get(id);
  if (hit) return Promise.resolve(hit);
  const current = pending.get(id);
  if (current) return current;
  const request = new Promise<Photo | null>((resolve, reject) => {
    if (!queue.size) setTimeout(flush, 15);
    queue.set(id, { resolve, reject });
  }).finally(() => pending.delete(id));
  pending.set(id, request);
  return request;
}
