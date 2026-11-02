/** Un lecteur CSV minimal (guillemets et retours à la ligne dans un champ acceptés), pour éviter une dépendance. */

/** Découpe un texte CSV en lignes de champs. */
export function lireLignesCsv(texte: string): string[][] {
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let champ = '';
  let entreGuillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const car = texte[i];
    if (entreGuillemets) {
      if (car === '"' && texte[i + 1] === '"') {
        champ += '"';
        i++;
      } else if (car === '"') {
        entreGuillemets = false;
      } else {
        champ += car;
      }
    } else if (car === '"') {
      entreGuillemets = true;
    } else if (car === ',') {
      ligne.push(champ);
      champ = '';
    } else if (car === '\n' || car === '\r') {
      if (car === '\r' && texte[i + 1] === '\n') i++;
      ligne.push(champ);
      lignes.push(ligne);
      ligne = [];
      champ = '';
    } else {
      champ += car;
    }
  }
  if (champ !== '' || ligne.length > 0) lignes.push([...ligne, champ]);
  return lignes.filter((l) => l.some((c) => c !== ''));
}

/** Découpe une seule ligne CSV en champs. */
export const decouperLigne = (ligne: string): string[] => lireLignesCsv(ligne)[0] ?? [];

/** Lit un CSV avec en-tête et renvoie une liste d'objets { colonne: valeur }. */
export function lireCsv(texte: string): Record<string, string>[] {
  const [entete, ...lignes] = lireLignesCsv(texte);
  if (!entete) return [];
  return lignes.map((valeurs) => Object.fromEntries(entete.map((c, i) => [c, valeurs[i] ?? ''])));
}

/** Un champ numérique, ou null s'il est vide. */
export const nombreOuNull = (v: string | undefined): number | null => (v === undefined || v === '' ? null : Number(v));
