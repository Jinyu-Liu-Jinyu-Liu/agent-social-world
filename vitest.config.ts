import { defineConfig } from "vitest/config";
export default defineConfig({ test: { testTimeout: 20000, hookTimeout: 20000, include: ["**/*.test.ts"], exclude: ["node_modules/**", "tests/e2e/**"] } });
