import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const isSingleFile = process.env.VITE_SINGLE_FILE === 'true';

export default defineConfig({
  // Supports GitHub Pages project subpaths (e.g. /nexa-ai/) via VITE_BASE_PATH,
  // while defaulting to relative './' so builds work on any subpath or static host.
  base: isSingleFile ? './' : process.env.VITE_BASE_PATH || './',
  plugins: [react(), tailwindcss(), ...(isSingleFile ? [viteSingleFile()] : [])],
  build: isSingleFile
    ? {
        target: 'es2022',
        outDir: 'standalone',
        emptyOutDir: true,
        sourcemap: false,
      }
    : {
        target: 'es2022',
        sourcemap: false,
        rollupOptions: {
          output: {
            manualChunks: {
              react: ['react', 'react-dom'],
              markdown: ['react-markdown', 'remark-gfm', 'rehype-highlight'],
              icons: ['lucide-react'],
            },
          },
        },
      },
  test: {
    environment: 'node',
    globals: false,
  },
});
