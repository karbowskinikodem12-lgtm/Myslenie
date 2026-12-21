import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' keeps every asset path relative, so the build works from any sub-folder
// (e.g. GitHub Pages at /<repo>/swim/) and from a plain static server.
export default defineConfig({
  base: './',
  plugins: [react()],
  test: { environment: 'node', include: ['tests/**/*.test.js'] },
});
