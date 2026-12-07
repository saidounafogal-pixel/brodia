// @lovable.dev/vite-tanstack-config inclut déjà : tanstackStart, React, Tailwind, alias @, variables VITE_*,
// et la construction nitro pour Cloudflare (comme MY FSS). Ne pas les rajouter.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  tanstackStart: { server: { entry: "server" } },
  vite: {
    plugins: [
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: null,
        manifest: false,
        devOptions: { enabled: false },
        filename: "sw.js",
        outDir: ".output/public",
        workbox: {
          globPatterns: ["**/*.{js,css,webmanifest}", "icons/*.png", "favicon.png", "logo-*.webp"],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          navigateFallback: null,
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            { urlPattern: ({ url }) => url.origin === "https://fonts.googleapis.com", handler: "StaleWhileRevalidate", options: { cacheName: "brodia-font-css" } },
            { urlPattern: ({ url }) => url.origin === "https://fonts.gstatic.com", handler: "CacheFirst", options: { cacheName: "brodia-fonts", cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 20, maxAgeSeconds: 31536000 } } },
          ],
        },
      }),
    ],
  },
});
