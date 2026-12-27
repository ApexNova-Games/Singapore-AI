import { defineConfig, type Plugin } from 'vite';
import tailwindcss from '@tailwindcss/vite';

/**
 * Platform separation plugin:
 * - On web builds (default / BUILD_TARGET=web): keeps the single exact AdSense script in <head>.
 * - On Android / iOS native builds (BUILD_TARGET=android | ios): physically removes all AdSense
 *   script tags from the compiled HTML so AdSense is completely excluded (never merely hidden via CSS).
 */
function resolveBuildTarget(): 'web' | 'android' | 'ios' {
  const raw = String(process.env.BUILD_TARGET || process.env.VITE_APP_PLATFORM || 'web')
    .trim()
    .toLowerCase();
  if (raw === 'android' || raw === 'playstore') return 'android';
  if (raw === 'ios' || raw === 'appstore') return 'ios';
  return 'web';
}

function platformAdSensePlugin(target: 'web' | 'android' | 'ios'): Plugin {
  const adsenseRegex = /<script\b[^>]*pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js[^>]*>[\s\S]*?<\/script>\s*/gi;
  return {
    name: 'sg-platform-adsense-separation',
    transformIndexHtml(html) {
      if (target !== 'web') {
        // Completely strip AdSense tags from native Android/iOS builds
        return html.replace(adsenseRegex, '');
      }
      // Guarantee AdSense script appears at most ONCE on web builds
      let seen = false;
      return html.replace(adsenseRegex, (match) => {
        if (seen) return '';
        seen = true;
        return match;
      });
    },
  };
}

const buildTarget = resolveBuildTarget();

export default defineConfig({
  plugins: [tailwindcss(), platformAdSensePlugin(buildTarget)],
  define: {
    __SG_APP_PLATFORM__: JSON.stringify(buildTarget),
    __SG_ADSENSE_ENABLED__: JSON.stringify(buildTarget === 'web'),
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    hmr: false,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    chunkSizeWarningLimit: 1800,
  },
  resolve: {
    alias: {
      rapier3d: '/node_modules/@dimforge/rapier3d-simd-compat/rapier',
    },
  },
});
