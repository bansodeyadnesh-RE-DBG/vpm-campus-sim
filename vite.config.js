import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function collectDistFiles(dir, baseDir = dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectDistFiles(full, baseDir));
    } else {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      if (rel === 'asset-manifest.json' || rel === 'sw.js' || rel.endsWith('.map')) {
        continue;
      }
      const stat = fs.statSync(full);
      results.push({ rel, full, bytes: stat.size });
    }
  }
  return results;
}

function assetManifestPlugin() {
  let outDir = 'dist';
  return {
    name: 'vpm-asset-manifest',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = collectDistFiles(outDir).sort((a, b) => a.rel.localeCompare(b.rel));
      const hash = crypto.createHash('sha256');
      let totalBytes = 0;
      const assets = [];

      for (const f of files) {
        const content = fs.readFileSync(f.full);
        hash.update(f.rel);
        hash.update(content);
        totalBytes += f.bytes;
        assets.push({
          url: `/${f.rel}`,
          bytes: f.bytes,
        });
      }

      const manifest = {
        version: hash.digest('hex').slice(0, 10),
        generatedAt: new Date().toISOString(),
        totalBytes,
        assets,
      };
      fs.writeFileSync(path.join(outDir, 'asset-manifest.json'), JSON.stringify(manifest, null, 2));
    },
  };
}

export default defineConfig({
  plugins: [assetManifestPlugin()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'three-vendor',
              test: /node_modules[\\/]three[\\/]/,
            },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      '/ws': {
        target: 'http://127.0.0.1:3000',
        ws: true,
        changeOrigin: true,
      },
      '/health': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
});
