import { defineConfig } from 'vite';
export default defineConfig({
  build: { outDir: 'dist', assetsDir: 'assets', rollupOptions: { output: { entryFileNames: 'app.js', inlineDynamicImports: true } }, chunkSizeWarningLimit: 4000 },
});
