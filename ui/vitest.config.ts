import { defineConfig } from "vitest/config";

// Les tests des écrans tournent dans un faux navigateur (happy-dom), car les
// écrans sont des éléments Lit. vite.config.ts reste la configuration de la
// construction.
export default defineConfig({
  test: {
    environment: "happy-dom",
    include: ["test/**/*.test.ts"],
  },
});
