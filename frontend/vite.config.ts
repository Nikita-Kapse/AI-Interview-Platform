import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '::',
    port: 8080,
    hmr: { overlay: false },
  },
  build: {
    outDir: 'dist',
    sourcemap: false, // Disable in production to reduce bundle size
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          firebase: ['firebase/app', 'firebase/auth'],
          ui: ['@radix-ui/react-dialog', 'lucide-react'],
        }
      }
    }
  },
  preview: {
    port: 4173,
    host: true
  }
});
