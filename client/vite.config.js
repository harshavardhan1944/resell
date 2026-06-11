import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // When building for GitHub Pages, set base to /resell/
  // In production the frontend talks to VITE_API_URL (the Railway/Render backend)
  base: mode === "production" ? "/resell/" : "/",
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:4000",
      "/uploads": "http://localhost:4000"
    }
  }
}));
