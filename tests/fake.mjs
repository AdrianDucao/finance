// An in-memory stand-in for the Sheets API, filled from the sample workbook.
import { RANGES } from '../model.js';
const col = s => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export function fakeSheets(raw) {
  const tabs = {}, named = {}, tab = n => tabs[n] ??= new Map();
  const parse = r => { const m = r.match(/^'?([^'!]+)'?!([A-Z]+)(\d+)(?::([A-Z]+)(\d+)?)?$/); return m && { t: m[1], c0: col(m[2]), r0: +m[3], c1: col(m[4] || m[2]), r1: m[4] ? +(m[5] || 1e6) : +m[3] }; };
  const put = (t, r, vals, c0 = 0) => { const row = tab(t).get(r) || []; vals.forEach((v, i) => row[c0 + i] = v); tab(t).set(r, row); };
  for (const k in RANGES) { const p = parse(RANGES[k]); if (!p) { named[RANGES[k]] = raw[k]; continue; } raw[k].forEach((r, i) => put(p.t, p.r0 + i, r, p.c0)); }
  const read = range => {
    const p = parse(range); if (!p) return named[range] || [];
    const last = Math.min(p.r1, Math.max(0, ...tab(p.t).keys())), out = [];
    for (let r = p.r0; r <= last; r++) { const row = Array.from({ length: p.c1 - p.c0 + 1 }, (_, i) => tab(p.t).get(r)?.[p.c0 + i] ?? ''); while (row.length && row.at(-1) === '') row.pop(); out.push(row); }
    while (out.length && !out.at(-1).length) out.pop(); return out;
  };
  const f = { status: 200, bodies: [], put, clear: t => tab(t).clear(), row: (t, r, n) => Array.from({ length: n }, (_, i) => tab(t).get(r)?.[i] ?? '') };
  f.handle = (url, opt = {}) => {
    const u = new URL(url), path = decodeURIComponent(u.pathname.split('/').slice(4).join('/'));
    if (f.status !== 200) return [f.status, { error: { message: 'x' } }];
    if (opt.method === 'POST') {
      if (f.dropNextWrite) { f.dropNextWrite = false; return null; }
      const b = JSON.parse(opt.body); f.bodies.push(b); for (const d of b.data) { const p = parse(d.range); d.values.forEach((v, i) => put(p.t, p.r0 + i, v, p.c0)); }
      if (f.loseNextWrite) { f.loseNextWrite = false; return null; } return [200, {}];
    }
    if (path.endsWith('values:batchGet')) return [200, { valueRanges: u.searchParams.getAll('ranges').map(r => ({ range: r, values: read(r) })) }];
    return [200, { values: read(path.slice(7)) }];
  };
  f.fetch = async (url, opt) => { const r = f.handle(url, opt); if (!r) throw new TypeError('network'); return new Response(JSON.stringify(r[1]), { status: r[0] }); };
  return f;
}
