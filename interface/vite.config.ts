// L'interface du jeu (Vite). Chemins relatifs : le build se déploie sur n'importe quel hébergement statique.
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { outDir: '../dist/jeu', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
});
