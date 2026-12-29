import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { TanStackRouterVite } from '@tanstack/router-vite-plugin';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    TanStackRouterVite({ autoCodeSplitting: false }),
    react(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@vidyafloww/api': path.resolve(__dirname, '../../packages/api/index.ts'),
      '@vidyafloww/ui': path.resolve(__dirname, '../../packages/ui/index.ts'),
      '@vidyafloww/types': path.resolve(__dirname, '../../packages/types/index.ts'),
      '@vidyafloww/utils': path.resolve(__dirname, '../../packages/utils/index.ts'),
      '@vidyafloww/constants': path.resolve(__dirname, '../../packages/constants/index.ts'),
      '@vidyafloww/hooks': path.resolve(__dirname, '../../packages/hooks/index.ts'),
      '@vidyafloww/validation': path.resolve(__dirname, '../../packages/validation/index.ts'),
    },
  },
  server: {
    host: true,
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:8000',
        ws: true,
      },
    },
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('react-dom') || id.includes('/react/') || id.includes('\\react\\') || id.includes('@radix-ui')) {
            return 'react-vendor';
          }
          if (id.includes('@tanstack/react-router') || id.includes('@tanstack/router-core')) {
            return 'router-vendor';
          }
          if (id.includes('@tanstack/react-query')) {
            return 'query-vendor';
          }
          if (id.includes('@tanstack/react-table')) {
            return 'table-vendor';
          }
          if (id.includes('framer-motion') || id.includes('motion-')) {
            return 'motion-vendor';
          }
          if (id.includes('lucide-react')) {
            return 'icons-vendor';
          }
          if (id.includes('jszip') || id.includes('zustand') || id.includes('dompurify')) {
            return 'utils-vendor';
          }
          return undefined;
        },
      },
    },
  },
});
