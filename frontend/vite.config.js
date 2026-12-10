import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// In development, /api and /uploads are forwarded to the Express backend (default port 5000)
const API = process.env.VITE_PROXY_TARGET || "http://localhost:5000";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    open: true,
    proxy: { "/api": API, "/uploads": API },
  },
  preview: { port: 4173, proxy: { "/api": API, "/uploads": API } },
});
