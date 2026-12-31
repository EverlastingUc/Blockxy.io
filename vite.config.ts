import { defineConfig } from "vite";

export default defineConfig({
  server: { host: "0.0.0.0", proxy: { "/api/social": "http://127.0.0.1:8788" } },
  preview: { proxy: { "/api/social": "http://127.0.0.1:8788" } },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/three/")) return "three-vendor";
        },
      },
    },
  },
});
