import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Builds the widget into one self-contained HTML file (dist/ui/app.html),
// which the Worker bundles as a string and serves as the ui:// resource.
export default defineConfig({
  root: "src/ui",
  plugins: [viteSingleFile()],
  build: {
    outDir: "../../dist/ui",
    emptyOutDir: true,
    rollupOptions: { input: "src/ui/app.html" },
  },
});
