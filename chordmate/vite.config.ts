import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { configDefaults } from "vitest/config";

/**
 * The song quiz is a second page of the same build (quiz.html), shown under /quiz. In production
 * nginx serves it there (nginx.conf); this does the same for the development server, which on
 * its own answers unknown paths with index.html.
 */
function quizPage(): Plugin {
  return {
    name: "quiz-page",
    configureServer(server) {
      server.middlewares.use((request, _response, next) => {
        if (request.url !== undefined && /^\/quiz([/?]|$)/.test(request.url)) {
          request.url = "/quiz.html";
        }
        next();
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), quizPage()],
  base: "/",
  build: {
    rollupOptions: { input: ["index.html", "quiz.html"] },
  },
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
