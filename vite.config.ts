import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths only, so the build works from any sub-folder / static host.
  base: './',
  build: {
    chunkSizeWarningLimit: 2000, // Phaser itself is ~1.2 MB minified
  },
  server: { host: true },
});
