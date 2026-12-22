// Small key-value store on this device (IndexedDB). Holds the last copy of the
// workbook data, unsent entries and the short-lived Google pass.
let db;
const open = () => db ??= new Promise((ok, no) => {
  const r = indexedDB.open('finance-app', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { db = undefined; no(r.error); };
});
const run = async (mode, fn) => {
  const d = await open();
  return new Promise((ok, no) => {
    const t = d.transaction('kv', mode), q = fn(t.objectStore('kv'));
    t.oncomplete = () => ok(q.result);
    t.onerror = t.onabort = () => no(t.error);
  });
};
export const get = k => run('readonly', s => s.get(k));
export const set = (k, v) => run('readwrite', s => s.put(v, k));
export const del = k => run('readwrite', s => s.delete(k));
export const clear = () => run('readwrite', s => s.clear());
