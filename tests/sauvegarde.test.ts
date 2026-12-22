import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { verifierPack } from '../src/jeu/pack.js';
import { avancer, decider, nouvellePartie } from '../src/jeu/simulation.js';
import { detailFacture, factureDuJour } from '../interface/src/ui/facture.js';
import { depuisTexte, factureEnAttente, ouEnEst, versTexte } from '../interface/src/appli/sauvegarde.js';

const pack = verifierPack(JSON.parse(readFileSync(new URL('../interface/public/pack.json', import.meta.url), 'utf-8')));
const zone = pack.pays[0]!.zone;
const jours = (n: number) => { let p = nouvellePartie(pack, zone); for (let i = 0; i < n; i++) p = avancer(pack, p); return p; };
const base = { pack, deProf: false, historique: [], fraction: 0.4, dejaDit: ['budget50'], indexVitesse: 2 };

describe('sauvegarde de la partie', () => {
  it('retrouve la partie telle quelle, sans recopier le pack standard', () => {
    const partie = decider(pack, jours(5), { batch: 8 });
    const texte = versTexte({ ...base, partie }, new Date('2026-12-03T08:00:00Z'));
    expect(texte).not.toContain('"genereLe"');
    const r = depuisTexte(texte, pack)!;
    expect(r.partie).toEqual(partie);
    expect(r.pack).toBe(pack);
    expect(r).toMatchObject({ deProf: false, fraction: 0.4, dejaDit: ['budget50'], indexVitesse: 2, enregistreeLe: '2026-12-03T08:00:00.000Z' });
  });

  it('garde le pack d’une partie de professeur', () => {
    const prof = { ...pack, nom: 'Classe de 3e B' };
    const r = depuisTexte(versTexte({ ...base, pack: prof, deProf: true, partie: jours(2) }), pack)!;
    expect(r.deProf).toBe(true);
    expect(r.pack.nom).toBe('Classe de 3e B');
  });

  it('ignore une sauvegarde absente, abîmée, terminée ou devenue injouable', () => {
    expect(depuisTexte(null, pack)).toBeNull();
    expect(depuisTexte('{pas du json', pack)).toBeNull();
    expect(depuisTexte(versTexte({ ...base, partie: { ...jours(1), fin: 'budget' } }), pack)).toBeNull();
    const ailleurs = { ...jours(1), zone: 'ATLANTIDE' };
    expect(depuisTexte(versTexte({ ...base, partie: ailleurs }), pack)).toBeNull();
    const froidDisparu = decider(pack, jours(1), { refroidissement: 'glacier' });
    expect(depuisTexte(versTexte({ ...base, partie: froidDisparu }), pack)).toBeNull();
  });

  it('reprend une partie gardée avant la facture détaillée, sans rien perdre du total', () => {
    const vieille = JSON.parse(versTexte({ ...base, partie: jours(3) })) as { partie: { mois: Record<string, unknown> } };
    delete vieille.partie.mois.parUsage; delete vieille.partie.mois.jours;
    const { partie } = depuisTexte(JSON.stringify(vieille), pack)!;
    expect(partie.mois).toMatchObject({ parUsage: {}, jours: [], servies: jours(3).mois.servies });
    const lendemain = avancer(pack, partie), html = detailFacture(pack, lendemain);
    expect(lendemain.mois.jours).toHaveLength(1);
    expect(html).toContain('Avant la mise à jour');
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('une partie de la version 0.5 garde ses jours passés, sans leur détail par type de question', () => {
    const vieille = JSON.parse(versTexte({ ...base, partie: jours(3) })) as { partie: Record<string, unknown> };
    delete vieille.partie.decisionsPassees;
    const partie = avancer(pack, depuisTexte(JSON.stringify(vieille), pack)!.partie);
    const ancien = factureDuJour(pack, partie, 1), nouveau = factureDuJour(pack, partie, 3);
    expect(ancien).toContain('Facture du jour 2');
    expect(ancien).toContain('non détaillé');
    expect(ancien).not.toMatch(/NaN|undefined|Infinity/);
    expect(nouveau).toContain('Mails');
    // Et une fois gardée puis relue, tout est encore là.
    expect(factureDuJour(pack, depuisTexte(versTexte({ ...base, partie }), pack)!.partie, 3)).toBe(nouveau);
  });

  it('dit où en est la partie, facture de fin de mois comprise', () => {
    const n = pack.reglages.joursParMois;
    expect(ouEnEst(pack, jours(0))).toEqual({ mois: 1, jour: 1 });
    expect(ouEnEst(pack, jours(3))).toEqual({ mois: 1, jour: 4 });
    const finDuMois = jours(n);
    expect(factureEnAttente(pack, finDuMois)).toBe(true);
    expect(ouEnEst(pack, finDuMois)).toEqual({ mois: 1, jour: n });
  });
});
