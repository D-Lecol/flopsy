import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  arrondiPuissanceDeDeux,
  calculerModele,
  CRITERES,
  energieParTokenWh,
  memoireModeleGo,
  nombreDeGpu,
  partDeVieUtilisee,
  type Constantes,
  type Fourchette,
  type MixElectrique,
} from '../src/calcul/index.js';

interface Reference {
  ecologits: string;
  constantes: Constantes;
  datacenters: Record<string, { pays: string; pue: [number, number]; wue: [number, number] }>;
  mix: Record<string, { gwp: number; adpe: number; pe: number; wue: number }>;
  cas: {
    modele: { fournisseur: string; nom: string; actifs: [number, number]; total: [number, number]; tps: number | null; ttft: number | null };
    tokens: number;
    attendu: {
      energieKwh: [number, number];
      eauL: [number, number];
      total: Record<string, [number, number]>;
      usage: Record<string, [number, number]>;
      fabrication: Record<string, [number, number]>;
    };
  }[];
}

const ref = JSON.parse(readFileSync(new URL('./fixtures/reference-ecologits.json', import.meta.url), 'utf-8')) as Reference;
const c = ref.constantes;
const f = ([bas, haut]: [number, number]): Fourchette<number> => ({ bas, haut });
const mixDe = (zone: string): MixElectrique => {
  const m = ref.mix[zone]!;
  return { zone, parKwh: { gwp: m.gwp, adpe: m.adpe, pe: m.pe }, eauLParKwh: m.wue };
};

/** Écart relatif, pour comparer des nombres de tailles très différentes. */
const ecartRelatif = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-300);

describe('les petites fonctions', () => {
  it('arrondit à la puissance de 2 supérieure', () => {
    expect([1, 2, 3, 5, 8, 9].map(arrondiPuissanceDeDeux)).toEqual([1, 2, 4, 8, 8, 16]);
  });

  it('un modèle de 70 milliards en 16 bits demande 168 Go, donc 4 GPU de 80 Go', () => {
    const memoire = memoireModeleGo(70, 16, 1.2);
    expect(memoire).toBeCloseTo(168);
    expect(nombreDeGpu(memoire, 80)).toBe(4);
  });

  it('l’énergie par token augmente avec la taille du modèle', () => {
    expect(energieParTokenWh(70, 64, c.regressionEnergie)).toBeGreaterThan(energieParTokenWh(8, 64, c.regressionEnergie));
  });

  it('la part de vie utilisée est la durée divisée par (vie × batch)', () => {
    expect(partDeVieUtilisee(64, 64, 64)).toBeCloseTo(1 / 64);
  });
});

describe(`identique à la librairie officielle EcoLogits ${ref.ecologits}`, () => {
  it(`sur ${ref.cas.length} calculs (tous les modèles × 4 longueurs de réponse)`, () => {
    let pire = 0;
    for (const cas of ref.cas) {
      const dc = ref.datacenters[cas.modele.fournisseur]!;
      const r = calculerModele(
        c,
        {
          fournisseur: cas.modele.fournisseur,
          nom: cas.modele.nom,
          paramsActifsMd: f(cas.modele.actifs),
          paramsTotalMd: f(cas.modele.total),
          tokensParSeconde: cas.modele.tps,
          delaiPremierTokenS: cas.modele.ttft,
        },
        { pays: dc.pays, pue: f(dc.pue), wueLParKwh: f(dc.wue) },
        mixDe(dc.pays),
        cas.tokens,
      );
      const paires: [number, number][] = [
        [r.bas.energieKwh, cas.attendu.energieKwh[0]],
        [r.haut.energieKwh, cas.attendu.energieKwh[1]],
        [r.bas.eauL, cas.attendu.eauL[0]],
        [r.haut.eauL, cas.attendu.eauL[1]],
      ];
      for (const k of CRITERES) {
        for (const groupe of ['total', 'usage', 'fabrication'] as const) {
          paires.push([r.bas[groupe][k], cas.attendu[groupe][k]![0]], [r.haut[groupe][k], cas.attendu[groupe][k]![1]]);
        }
      }
      for (const [nous, eux] of paires) pire = Math.max(pire, ecartRelatif(nous, eux));
    }
    expect(pire).toBeLessThan(1e-12);
  });
});
