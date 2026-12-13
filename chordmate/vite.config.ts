import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { configDefaults } from "vitest/config";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "/",
  // The backend's paths, under the page's own address as in production (nginx.conf). Reachable
  // from other devices too (dev.sh starts Vite with --host).
  server: {
    proxy: Object.fromEntries(
      ["/graphql", "/spotify", "/callback"].map((path) => [path, "http://localhost:3000"])
    ),
  },
  test: {
    globals: true, // use global `describe`, `it`, `expect`
    environment: "jsdom", // browser-like environment
    include: ["**/*.test.ts", "**/*.test.tsx"], // which files to run
    exclude: [...configDefaults.exclude],
  },
});
