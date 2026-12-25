// worker.js-ке тапсырма жібереді. Worker ашылмаса, сол есеп осы ағында орындалады.
let n = 0; const wait = new Map(), pool = [];
const spawn = () => { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data: d }) => { const j = wait.get(d.id); if (!j) return; if (d.p != null) return j.onP?.(d.p); wait.delete(d.id); d.e ? j.no(new Error(d.e)) : j.ok(d.r); }; w.onerror = () => { w.dead = true; for (const [k, j] of wait) if (j.w === w) { wait.delete(k); j.retry(); } }; return w; };
/** lane — қай ағында (0 немесе 1). */
export function bake(fn, args = [], { lane = 0, onProgress } = {}) {
  const here = async () => (await import('./scene/bake.js'))[fn](...args, onProgress);
  return new Promise((ok, no) => {
    const retry = () => here().then(ok, no); let w;
    try { w = pool[lane] || (pool[lane] = spawn()); } catch { return retry(); } if (w.dead) return retry();
    const id = ++n; wait.set(id, { ok, no, onP: onProgress, w, retry }); w.postMessage({ id, fn, args });
  });
}
/** assets жолы сайттың түбірінен есептеледі: орысша бет ru/ папкасында тұр. */
export const url = (p) => new URL('../' + p.replace(/^(\.\.\/)+/, ''), import.meta.url).href;
export const closeWorkers = () => { for (const w of pool) w?.terminate(); pool.length = 0; };
