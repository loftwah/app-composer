import { DurableObject } from "cloudflare:workers";
import { createKernel } from "./vendor/web.mjs";
import unkernel from "./unkernel-up.wasm";
import jspi from "./jspi.wasm";

export default {
  async fetch(request, env) {
    if (!env.LAB_KEY || request.headers.get("Authorization") !== `Bearer ${env.LAB_KEY}`
      || request.method !== "GET" || new URL(request.url).pathname !== "/probe") {
      return new Response("Not found", { status: 404 });
    }
    return env.LAB.getByName("single-kernel-probe").fetch(request);
  },
};

export class KernelProbe extends DurableObject {
  async fetch() {
    if (this.used) return new Response("Probe already attempted in this instance", { status: 429 });
    this.used = true;
    const report = {
      source: "pithings/unkernel v0.3.0-261130-3ef745b",
      cpus: 1,
      jit: false,
      requestedGuestMiB: 48,
      importCount: WebAssembly.Module.imports(unkernel).length,
      embeddedInitrdBytes: WebAssembly.Module.customSections(unkernel, "unkernel.initrd")[0]?.byteLength,
      suspending: typeof WebAssembly.Suspending,
      promising: typeof WebAssembly.promising,
    };
    try {
      await WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));
      report.dynamicCompilation = "accepted";
    } catch (error) {
      report.dynamicCompilation = `${error.name}: ${error.message}`;
    }
    try {
      const f = new WebAssembly.Suspending(() => new Promise(resolve => setTimeout(() => resolve(42), 5)));
      const instance = new WebAssembly.Instance(jspi, { m: { f } });
      report.staticJspiResult = await WebAssembly.promising(instance.exports.g)();
    } catch (error) {
      report.staticJspiError = `${error.name}: ${error.message}`;
    }

    let vm;
    const start = performance.now();
    const decoder = new TextDecoder();
    const signal = AbortSignal.timeout(4000);
    const logs = [];
    let guest = "";
    try {
      vm = await createKernel({
        kernel: unkernel, cpus: 1, memoryMiB: 48, memoryFallbackMiB: [],
        jit: false, net: false, vsock: false, signal,
        onOutput: bytes => { guest = (guest + decoder.decode(bytes, { stream: true })).slice(-3500); },
        log: message => { if (logs.length < 18) logs.push(String(message).slice(0, 320)); },
      });
      report.vm = { guestMiB: vm.memoryMiB };
      vm.write("printf 'KERNEL_PROBE_%s\\n' 'READY'\n");
      for (let attempt = 0; attempt < 30 && !guest.includes("KERNEL_PROBE_READY"); attempt++) {
        await new Promise(resolve => setTimeout(resolve, 60));
      }
      report.shellMarker = guest.includes("KERNEL_PROBE_READY");
    } catch (error) {
      report.kernelError = `${error.name}: ${error.message}`;
      if (error.cause) report.kernelCause = `${error.cause.name}: ${error.cause.message}`;
    } finally {
      vm?.stop();
    }
    report.kernelElapsedMs = performance.now() - start;
    report.logs = logs;
    report.guest = guest;
    console.log(JSON.stringify({ type: "kernel-probe", ...report, guest: undefined }));
    return Response.json(report, { headers: { "Cache-Control": "no-store" } });
  }
}
