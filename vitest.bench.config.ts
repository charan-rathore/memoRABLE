import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Measurements that depend on the machine rather than the code. They sit
// outside the default `npm test` include on purpose: a wall-clock budget under
// parallel load reports how busy the box is, and a suite that goes red for that
// teaches everyone to ignore red. Run them with `npm run bench:dedupe`.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@tests": fileURLToPath(new URL("./tests", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/bench/**/*.bench.ts"],
    setupFiles: ["tests/setup.ts"],
    globals: false,
  },
});
