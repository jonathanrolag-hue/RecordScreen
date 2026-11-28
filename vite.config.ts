import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function ffmpegAssetsPlugin(): Plugin {
  const ffmpegCoreDir = path.resolve(__dirname, 'node_modules/@ffmpeg/core/dist/esm');
  const files = ['ffmpeg-core.js', 'ffmpeg-core.wasm'];

  return {
    name: 'serve-and-copy-ffmpeg-core',
    configureServer(server) {
      server.middlewares.use('/ffmpeg', (req, res, next) => {
        const cleanUrl = (req.url || '').split('?')[0].replace(/^\/+/, '');
        if (!files.includes(cleanUrl)) {
          return next();
        }
        const filePath = path.join(ffmpegCoreDir, cleanUrl);
        if (!fs.existsSync(filePath)) {
          return next();
        }
        res.setHeader(
          'Content-Type',
          cleanUrl.endsWith('.wasm') ? 'application/wasm' : 'application/javascript; charset=utf-8'
        );
        res.setHeader('Cache-Control', 'public, max-age=31536000');
        fs.createReadStream(filePath).pipe(res);
      });
    },
    closeBundle(error?: Error) {
      if (error) return;
      const distDir = path.resolve(__dirname, 'dist');
      const targetDir = path.join(distDir, 'ffmpeg');
      if (fs.existsSync(distDir) && fs.existsSync(ffmpegCoreDir)) {
        fs.mkdirSync(targetDir, {recursive: true});
        for (const file of files) {
          const src = path.join(ffmpegCoreDir, file);
          if (fs.existsSync(src)) {
            fs.copyFileSync(src, path.join(targetDir, file));
          }
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      ffmpegAssetsPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    optimizeDeps: {
      exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
