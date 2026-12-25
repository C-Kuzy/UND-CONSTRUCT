import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import istanbul from 'vite-plugin-istanbul';

const webRoot = fileURLToPath(new URL('./web', import.meta.url));
const collectCoverage = process.env.VITE_COVERAGE === 'true';

export default defineConfig({
  root: webRoot,
  appType: 'mpa',
  plugins: [
    tailwindcss(),
    ...(collectCoverage ? [istanbul({
      include: ['web/**/*.js', 'web/**/*.cjs', 'web/**/*.mjs'],
      extension: ['.js', '.cjs', '.mjs'],
      forceBuildInstrument: true,
    })] : []),
  ],

  // Base public path
  base: './',
  
  // Set public directory to false since we're managing assets manually
  publicDir: false,
  
  // Build configuration
  build: {
    outDir: '../dist',
    minify: 'terser', // Enable minification
    
    // Terser options for aggressive minification & security
    terserOptions: {
      compress: {
        drop_console: true, // Remove console.logs in production
        drop_debugger: true, // Remove debugger statements
        pure_funcs: ['console.log', 'console.info', 'console.debug'],
        passes: 2, // Multiple passes for better compression
      },
      mangle: {
        toplevel: true, // Mangle top-level variable names
        keep_classnames: false,
        keep_fnames: false,
      },
      format: { comments: false, /* Strip all comments */},
    },
    
    // Coverage builds are for tests only; normal production builds omit sourcemaps.
    sourcemap: collectCoverage,
    
    // Rolldown configuration with multiple entry points
    rolldownOptions: {
      input: {
        main: resolve(webRoot, 'index.html'),
        eula: resolve(webRoot, 'docs/EULA/EULA.html'),
        faq: resolve(webRoot, 'docs/FAQ/FAQ.html'),
        dino: resolve(webRoot, 'games/dino/dino.html'),
      },
      output: {
        // Content-based hashing for cache busting
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      },
    },

    cssCodeSplit: true, // CSS code splitting
    assetsInlineLimit: 4096, // Asset inline threshold (smaller assets inlined as base64)
    emptyOutDir: true, // Clear output directory before building
  },
  
  // Server configuration for local development
  server: { port: 3000, open: false },
  
  // Preview configuration
  preview: { port: 8080 },
});