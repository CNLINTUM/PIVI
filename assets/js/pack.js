// Binary packs: [u32 header length][JSON][arrays], gzip-compressed, decoded by the browser's own DecompressionStream.
const T = { float32: Float32Array, int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array, int8: Int8Array, int32: Int32Array };
const cache = new Map();
export function loadPack(url) {
  if (!cache.has(url)) cache.set(url, read(url).catch((e) => { cache.delete(url); throw e; }));
  return cache.get(url);
}
async function read(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  let buf = await r.arrayBuffer();
  const h = new Uint8Array(buf, 0, 2);
  if (h[0] === 0x1f && h[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true);
  const hdr = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const out = { meta: hdr.meta };
  for (const [k, a] of Object.entries(hdr.arrays)) {
    const len = a.shape.reduce((p, v) => p * v, 1);
    out[k] = new T[a.dtype](buf, 4 + n + a.offset, len);
    out[k].shape = a.shape;
  }
  return out;
}
