import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ETAPES, lireEtape } from '../src/calcul/etapes.js';
import { calculerModele } from '../src/calcul/requete.js';
import { versConstantes, versDatacenter, versMix, versModele } from '../src/db/conversions.js';
import type { LigneConstante, LigneFournisseur, LigneMix, LigneModele, LigneSource } from '../src/donnees/lignes.js';
import { provenanceDuCalcul } from '../src/services/provenance.js';

const propre = <T>(table: string) => JSON.parse(readFileSync(new URL(`../data/propre/${table}.json`, import.meta.url), 'utf-8')) as T;

const modeles = propre<LigneModele[]>('modeles');
const fournisseurs = propre<LigneFournisseur[]>('fournisseurs');
const mixes = propre<LigneMix[]>('mix_electriques');
const constantes = propre<LigneConstante[]>('constantes');
const sources = propre<LigneSource[]>('sources');

/** Les « {cle} » et « {=cle} » cités dans tous les calculs détaillés. */
const references = ETAPES.flatMap((e) => {
  const textes = typeof e.calcul === 'string' ? [e.calcul] : [e.calcul.alors, e.calcul.sinon];
  return textes.flatMap((t) => [...t.matchAll(/\{(=?)([^}]+)\}/g)].map(([, resultat, cle]) => ({ etape: e.cle, resultat: resultat === '=', cle: cle! })));
});

describe('calculs détaillés des étapes', () => {
  // Un modèle ouvert et un modèle fermé, pour couvrir les deux provenances de taille.
  const exemples = [modeles.find((m) => m.architecture_publiee)!, modeles.find((m) => !m.architecture_publiee)!];

  it.each(exemples.map((m) => [`${m.fournisseur}/${m.nom}`, m] as const))('ne citent que des valeurs connues (%s)', (_, modele) => {
    const fournisseur = fournisseurs.find((f) => f.id === modele.fournisseur)!;
    const mix = mixes.find((m) => m.zone === fournisseur.pays)!;
    const provenance = provenanceDuCalcul({ sources, modele, fournisseur, mix, constantes, tokens: 400, scenario: null });
    const detail = calculerModele(versConstantes(constantes), versModele(modele), versDatacenter(fournisseur), versMix(mix), 400).bas;
    for (const r of references) {
      if (r.resultat) expect(Number.isFinite(lireEtape(detail, r.cle)), `${r.etape} : {=${r.cle}}`).toBe(true);
      else expect(provenance[r.cle], `${r.etape} : {${r.cle}}`).toBeDefined();
    }
  });

  it('chaque valeur sourcée cite au moins une source, sauf une saisie', () => {
    const modele = exemples[0]!;
    const fournisseur = fournisseurs.find((f) => f.id === modele.fournisseur)!;
    const mix = mixes.find((m) => m.zone === fournisseur.pays)!;
    const provenance = provenanceDuCalcul({ sources, modele, fournisseur, mix, constantes, tokens: 400, scenario: null });
    const sansSource = Object.entries(provenance).filter(([, v]) => v.sources.length === 0).map(([cle]) => cle);
    expect(sansSource).toEqual(['tokens']);
  });
});
