import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');

    // SECURITY: `define` inlines the value into the client bundle, so the key is
    // readable by anyone who opens DevTools on a deployed build. This is
    // tolerable for local development only.
    //
    // The build below refuses to inline the key for production so it cannot be
    // shipped by accident. Restoring production scanning requires moving the
    // Gemini call behind a server-side endpoint — see docs/ROADMAP.md, Phase 0.
    const isProduction = mode === 'production';
    const apiKey = isProduction ? '' : env.GEMINI_API_KEY;

    if (isProduction && env.GEMINI_API_KEY) {
      console.warn(
        '\n[security] GEMINI_API_KEY was found but has NOT been bundled.\n' +
        '           Inlining it would publish the key to every visitor.\n' +
        '           Move the Gemini call server-side before deploying.\n'
      );
    }

    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react(), tailwindcss()],
      define: {
        'process.env.API_KEY': JSON.stringify(apiKey),
        'process.env.GEMINI_API_KEY': JSON.stringify(apiKey)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      },
      test: {
        environment: 'node',
        include: ['**/*.test.ts'],
      },
    };
});
