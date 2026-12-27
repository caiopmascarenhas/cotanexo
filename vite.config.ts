import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
const env = (globalThis as {process?:{env:Record<string,string|undefined>}}).process?.env ?? {};
export default defineConfig({
  base: env.VITE_BASE_PATH || (env.GITHUB_REPOSITORY ? "/" + env.GITHUB_REPOSITORY.split("/").pop() + "/" : "/loteria/"),
  plugins: [react()],
  server: { host: "0.0.0.0" },
});
