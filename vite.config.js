import { defineConfig } from 'vite';

// base: './' makes every asset path relative, so the build works when
// GitHub Pages serves it from a repository subdirectory (/the-grappler/).
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2019',
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks: { phaser: ['phaser'] }
      }
    }
  },
  server: { host: true }
});
