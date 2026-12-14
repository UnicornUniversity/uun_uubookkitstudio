// The window's code: built into one SystemJS module; uu5 libraries and React stay external and come from the uu5 loader.
// @uun/uustudio-ui (the shared window) is bundled in; its plugin puts the shared look and theme.js into dist/ui/ (index.html loads them).
import { defineConfig } from "vite";
import { studioUi, UI_EXTERNAL } from "@uun/uustudio-ui/vite";

// Ecc (editing of the components of a section) and uu5stringg01 come from the uu5 loader as well (index.html: uu5DemoDependencies)
export const EXTERNAL = [...UI_EXTERNAL, "uu_editablecomponentcontentg04", "uu5stringg01"];

export default defineConfig({
  root: "src/renderer",
  logLevel: "warn",
  plugins: [studioUi()],
  esbuild: { jsx: "transform", jsxFactory: "React.createElement", jsxFragment: "React.Fragment" },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
    lib: { entry: "src/main.jsx", formats: ["system"], fileName: () => "app.js" },
    rollupOptions: { external: EXTERNAL },
  },
});
