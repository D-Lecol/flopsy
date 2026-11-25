// L'interface du jeu (Vite). Chemins relatifs : le build se déploie sur n'importe quel hébergement statique.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/**
 * La version du jeu, affichée à côté du logo et publiée dans version.json (pour vérifier ce qui tourne en ligne) :
 * - le numéro vient de package.json (à monter à chaque version, avec un tag git vX.Y.Z) ;
 * - le commit vient de FLOPSY_COMMIT (passé par le CI à l'image Docker, qui n'a pas le dossier .git), sinon de git ;
 * - la date est celle de la construction.
 */
const numero = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;
function commitActuel() {
  if (process.env.FLOPSY_COMMIT) return process.env.FLOPSY_COMMIT.slice(0, 7);
  try { return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'local'; }
}
const version = { numero, commit: commitActuel(), date: new Date().toISOString() };

export default defineConfig({
  base: './',
  build: { outDir: '../dist/jeu', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  define: { __FLOPSY_VERSION__: JSON.stringify(version) },
  plugins: [{
    name: 'flopsy-version',
    apply: 'build',
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify(version, null, 2)}\n` }); },
  }],
});
