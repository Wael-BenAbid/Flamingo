import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // Older staff phones and tablets: Vite 8 would otherwise drop them.
    target: ['es2020', 'chrome87', 'edge88', 'firefox78', 'safari14'],
    cssTarget: ['chrome87', 'edge88', 'firefox78', 'safari14'],
    rollupOptions: {
      // The staff's site, and the page for clients, which loads none of it.
      input: ['index.html', 'bienvenue.html'].map((page) => fileURLToPath(new URL(page, import.meta.url))),
      output: {
        // Long-lived vendor chunks: a new deploy of the app code doesn't make
        // staff re-download React or Firebase.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/firebase/') || id.includes('/@firebase/')) return 'firebase';
          if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'react';
          if (id.includes('/motion') || id.includes('/framer-motion/')) return 'motion';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
    proxy: {
      '/functions': {
        target: 'https://us-central1-flamingo-ea5e5.cloudfunctions.net',
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/functions/, ''),
      },
    },
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    },
    hmr: true,
  },
});
