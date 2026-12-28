import { defineConfig } from 'vite';
// Alles werkt vanaf een relatief pad, zodat het spel ook in een submap op de VPS kan staan.
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 2500, assetsInlineLimit: 0 }, worker: { format: 'es' }, server: { port: 5173 } });
