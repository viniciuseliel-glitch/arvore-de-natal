// Mini wrapper de IndexedDB (chave/valor) para fotos e cache.
let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('arvore-natal', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }).catch((e) => { console.warn('IndexedDB indisponível', e); return null; });
  }
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  if (!d) return undefined;
  return new Promise((res, rej) => {
    const t = d.transaction('kv', mode);
    const req = fn(t.objectStore('kv'));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  });
}
export const idbGet = (k) => tx('readonly', (s) => s.get(k)).catch(() => undefined);
export const idbSet = (k, v) => tx('readwrite', (s) => s.put(v, k)).catch(() => undefined);
export const idbDel = (k) => tx('readwrite', (s) => s.delete(k)).catch(() => undefined);
