import { defineConfig } from "vitest/config";

export default defineConfig({
  base: process.env.GITHUB_ACTIONS === "true" ? "/machinchose/" : "/",
  build: { assetsInlineLimit: 0 },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
