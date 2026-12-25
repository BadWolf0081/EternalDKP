import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const backend = process.env.BACKEND_PROXY_TARGET || "http://127.0.0.1:5000";
const proxy = {
  "/auth": { target: backend, changeOrigin: false },
  "/api": { target: backend, changeOrigin: false },
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: "0.0.0.0", // Listen on all network interfaces
    proxy,
  },
  preview: {
    port: 4173,
    host: "0.0.0.0", // Listen on all network interfaces for preview
    proxy,
  },
});
