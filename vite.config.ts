import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** Con solo la dirección, Vite cambia el `Host` y el servidor rechaza todo lo que se guarda: no coincide con el origen de la página. */
const servidor = { target: "http://127.0.0.1:3210", changeOrigin: false };

export default defineConfig({
  root: "src/web",
  plugins: [react()],
  build: { outDir: "../../dist", emptyOutDir: true, assetsInlineLimit: 0 },
  server: { proxy: { "/api/": servidor, "/archivos": servidor } },
});
