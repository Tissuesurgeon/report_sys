import { defineConfig } from "vitest/config";
import path from "node:path";
import { loadTestEnv } from "./tests/env";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname), "server-only": path.resolve(__dirname, "tests/empty.ts") } },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    env: loadTestEnv(),
    globalSetup: ["tests/setup-db.ts"],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 120000,
  },
});
