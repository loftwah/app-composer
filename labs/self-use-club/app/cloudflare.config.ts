import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'riverton-rowing-club',
    entrypoint: 'src/worker.ts',
    compatibilityDate: '2026-10-13',
    compatibilityFlags: ['nodejs_compat'],
    workersDev: false,
    previewUrls: false,
    observability: { enabled: false },
    env: {
      PUBLIC_ORIGIN: bindings.text('http://localhost:8787'),
      DB: bindings.d1({
        name: 'riverton-rowing-club',
        id: '00000000-0000-4000-8000-000000000000',
      }),
    },
  },
});
