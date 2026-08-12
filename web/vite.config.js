import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import process from "node:process";

// The dev ports are read from the environment so that two checkouts of this
// repo (e.g. git worktrees, one per agent) can run their dev servers side by
// side. loadEnv rather than process.env because Vite only reads .env files
// *after* evaluating this config, so a bare process.env lookup would miss them.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [react()],
    test: {
      environment: "node",
      include: ["src/**/*.test.{js,jsx}"],
    },
    server: {
      port: Number(env.VITE_DEV_PORT) || 5173,
      proxy: {
        "/api": {
          target: env.VITE_API_TARGET || "http://localhost:4000",
          changeOrigin: true,
        },
      },
    },
  };
});
