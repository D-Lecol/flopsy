/** Les dossiers de données : brut (téléchargé tel quel) et propre (transformé, prêt à charger). */
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const RACINE = fileURLToPath(new URL('../../', import.meta.url));
export const DOSSIER_BRUT = join(RACINE, 'data', 'brut');
export const DOSSIER_PROPRE = join(RACINE, 'data', 'propre');
export const MANIFESTE = join(DOSSIER_BRUT, 'manifeste.json');
/** Les valeurs écrites à la main, faute de source ouverte (chacune avec sa référence). */
export const HYPOTHESES = join(RACINE, 'data', 'hypotheses.json');
