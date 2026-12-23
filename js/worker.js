// Ауыр есептер (модельді ашу, қамыр торы, шу текстурасы) бөлек ағында жүреді: бет қатып қалмайды.
import * as BAKE from './scene/bake.js';
const buffers = (v, out = new Set()) => { if (v && typeof v === 'object') { if (ArrayBuffer.isView(v)) out.add(v.buffer); else for (const x of Object.values(v)) buffers(x, out); } return out; };
onmessage = async ({ data: { id, fn, args } }) => {
  try { const r = await BAKE[fn](...args, (p) => postMessage({ id, p })); postMessage({ id, r }, [...buffers(r)]); } catch (e) { postMessage({ id, e: String(e?.message || e) }); }
};
