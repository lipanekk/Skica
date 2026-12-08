import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Na GitHub Pages běží web na /<název-repa>/. V Actions se název vezme z GITHUB_REPOSITORY.
const repoName = process.env.GITHUB_REPOSITORY?.split("/")[1] ?? "Skica";

export default defineConfig({
  base: `/${repoName}/`,
  plugins: [react()],
});
