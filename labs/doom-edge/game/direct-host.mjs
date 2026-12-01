import module from "./doom-direct.wasm";

const noFile = () => 8;
const noWrite = () => 69;

export function startDirect(wad) {
  let exports;
  let diagnostic = "";
  const decoder = new TextDecoder();
  const memory = () => new DataView(exports.memory.buffer);
  const imports = {
    clock_time_get(_id, _precision, out) {
      memory().setBigUint64(out, BigInt(Date.now()) * 1_000_000n, true);
      return 0;
    },
    fd_fdstat_get(fd, out) {
      if (fd !== 1 && fd !== 2) return 8;
      new Uint8Array(exports.memory.buffer, out, 24).fill(0);
      memory().setUint8(out, 2);
      return 0;
    },
    fd_write(fd, iovs, count, out) {
      if (fd !== 1 && fd !== 2) return 8;
      const view = memory();
      let size = 0;
      for (let i = 0; i < count; i++) {
        const offset = view.getUint32(iovs + i * 8, true);
        const length = view.getUint32(iovs + i * 8 + 4, true);
        size += length;
        diagnostic = (diagnostic + decoder.decode(new Uint8Array(exports.memory.buffer, offset, length))).slice(-1400);
      }
      view.setUint32(out, size, true);
      return 0;
    },
    fd_close: noFile,
    fd_seek: noFile,
    fd_prestat_get: noFile,
    fd_prestat_dir_name: noFile,
    path_create_directory: noWrite,
    path_remove_directory: noWrite,
    path_rename: noWrite,
    path_unlink_file: noWrite,
    proc_exit(code) { throw new Error(`DOOM process exit ${code}: ${diagnostic.trim()}`); },
  };
  exports = new WebAssembly.Instance(module, { wasi_snapshot_preview1: imports }).exports;
  exports._initialize();
  const address = exports.allocate_wad(wad.byteLength);
  if (!address) throw new Error("Could not reserve read-only WAD memory");
  new Uint8Array(exports.memory.buffer, address, wad.byteLength).set(wad);
  exports.direct_start();
  return {
    key(code, down) { exports.direct_key(code, down); return true; },
    step(ticks) { for (let i = 0; i < ticks; i++) exports.direct_tick(); },
    frame(out) {
      const view = new Uint32Array(exports.memory.buffer, exports.direct_pixels(), out.length / 4);
      const pixels = new Uint32Array(out.buffer);
      for (let i = 0; i < view.length; i++) {
        const xrgb = view[i];
        pixels[i] = 0xff000000 | ((xrgb & 0xff) << 16) | (xrgb & 0xff00) | ((xrgb >>> 16) & 0xff);
      }
      return out;
    },
    stats() { return { wasmMemoryBytes: exports.memory.buffer.byteLength }; },
    stop() {},
  };
}
