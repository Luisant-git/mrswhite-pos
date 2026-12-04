import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  base: './',
  build: {
    outDir: '../android/app/src/main/assets/www',
    emptyOutDir: true,
    assetsInlineLimit: 100000000,
  },
});

