// L'interface du jeu (Vite). Chemins relatifs : le build se déploie sur n'importe quel hébergement statique.
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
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

/** Tous les fichiers d'un dossier, en chemins relatifs avec des « / ». */
const lister = (dossier: string): string[] => readdirSync(dossier, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => relative(dossier, join(f.parentPath, f.name)).split('\\').join('/'));

let dossierConstruit = '';

export default defineConfig({
  base: './',
  build: { outDir: '../dist/jeu', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  define: { __FLOPSY_VERSION__: JSON.stringify(version) },
  plugins: [{
    name: 'flopsy-version',
    apply: 'build',
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify(version, null, 2)}\n` }); },
  }, {
    /**
     * Le jeu hors ligne : sw.js, construit depuis hors-ligne/modele-sw.js avec la version et la liste de tous les
     * fichiers du jeu (une fois le build écrit, pour y trouver aussi ceux de public/).
     */
    name: 'flopsy-hors-ligne',
    apply: 'build',
    configResolved(config) { dossierConstruit = resolve(config.root, config.build.outDir); },
    closeBundle() {
      const fichiers = lister(dossierConstruit).filter((f) => f !== 'sw.js' && f !== 'version.json' && !f.endsWith('.map')).sort();
      const modele = readFileSync(new URL('./hors-ligne/modele-sw.js', import.meta.url), 'utf8');
      const sw = modele
        .replace('const VERSION = __VERSION__;', `const VERSION = ${JSON.stringify(version)};`)
        .replace('const FICHIERS = __FICHIERS__;', `const FICHIERS = ${JSON.stringify(fichiers)};`);
      if (/= __(VERSION|FICHIERS)__;/.test(sw)) throw new Error('hors-ligne/modele-sw.js : VERSION ou FICHIERS introuvable');
      writeFileSync(join(dossierConstruit, 'sw.js'), sw);
    },
  }],
});
