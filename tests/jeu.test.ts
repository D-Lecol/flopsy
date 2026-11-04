import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  avancer, copies, coutRequete, decider, equivalence, finDeMois, gpuParCopie, LITRES_PAR_PISCINE,
  nouvellePartie, racksUtilises, simulerJournee, type Pack, type Partie,
} from '../src/jeu/index.js';

// Le pack est produit par `npm run jeu:pack` à partir des données sourcées.
const pack = JSON.parse(readFileSync(new URL('../interface/public/pack.json', import.meta.url), 'utf-8')) as Pack;

const SOBRE = {
  'write-an-email': 'petit', 'small-conversation-with-a-chatbot': 'petit',
  'write-a-5-page-report': 'moyen', 'assist-application-development': 'moyen',
} as const;

const jouerJusquaLaFin = (p: Partie) => { while (!p.fin) p = avancer(pack, p); return p; };

describe('moteur du jeu', () => {
  it('le nombre de GPU par modèle vient du moteur de calcul (mémoire ÷ 80 Go)', () => {
    expect([gpuParCopie(pack, 'petit'), gpuParCopie(pack, 'moyen'), gpuParCopie(pack, 'grand')]).toEqual([1, 8, 32]);
    const p = nouvellePartie(pack, 'USA');
    expect(copies(pack, { ...p.decisions, racks: { petit: 1, moyen: 1, grand: 1 } }, 'grand')).toBe(1);
  });

  it('un petit modèle coûte bien moins cher que le grand pour le même mail', () => {
    const p = nouvellePartie(pack, 'USA');
    const mail = pack.usages.find((u) => u.id === 'write-an-email')!;
    const petit = coutRequete(pack, 'USA', p.decisions, 'petit', mail);
    const grand = coutRequete(pack, 'USA', p.decisions, 'grand', mail);
    expect(grand.energieKwh / petit.energieKwh).toBeGreaterThan(20);
  });

  // L'eau vient surtout de la production d'électricité : le refroidissement à air n'enlève que l'eau du site.
  it('le refroidissement à air consomme moins d’eau, et un plus gros batch moins d’énergie par token', () => {
    const p = nouvellePartie(pack, 'USA');
    const mail = pack.usages[0]!;
    const evaporatif = coutRequete(pack, 'USA', p.decisions, 'grand', mail);
    const sec = coutRequete(pack, 'USA', { ...p.decisions, refroidissement: 'sec' }, 'grand', mail);
    expect(sec.eauL).toBeLessThan(evaporatif.eauL);
    const gros = coutRequete(pack, 'USA', { ...p.decisions, batch: 256 }, 'grand', mail);
    expect(gros.energieParTokenUnGpuWh).toBeLessThan(evaporatif.energieParTokenUnGpuWh);
    expect(gros.latenceS).toBeGreaterThan(evaporatif.latenceS);
  });

  it('refuse plus de racks que d’emplacements', () => {
    const p = nouvellePartie(pack, 'USA');
    expect(decider(pack, p, { racks: { petit: 10, moyen: 10, grand: 10 } })).toBe(p);
    expect(racksUtilises(decider(pack, p, { racks: { petit: 4, moyen: 4, grand: 4 } }).decisions)).toBe(12);
  });

  it('sans rack pour un modèle, ses requêtes sont refusées', () => {
    const p = decider(pack, nouvellePartie(pack, 'USA'), { racks: { petit: 0, moyen: 0, grand: 0 } });
    const j = simulerJournee(pack, p);
    expect(j.servies).toBe(0);
    expect(j.qualite).toBe(0);
  });

  it('tout envoyer au grand modèle épuise la réserve d’eau ; router sobrement tient la partie', () => {
    const gourmand = jouerJusquaLaFin(nouvellePartie(pack, 'USA'));
    expect(gourmand.fin).toBe('eau');
    const sobre = jouerJusquaLaFin(decider(pack, nouvellePartie(pack, 'USA'), { racks: { petit: 2, moyen: 6, grand: 4 }, routage: SOBRE }));
    expect(sobre.fin).toBe('terminee');
    expect(sobre.total.eauL).toBeLessThan(pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE);
    expect(sobre.recettesDollar).toBeLessThan(gourmand.recettesDollar * 2);
  });

  it('chaque fin de mois tombe tous les 30 jours, et les équivalences se calculent', () => {
    let p = nouvellePartie(pack, 'FRA');
    for (let i = 0; i < 30; i++) p = avancer(pack, p);
    expect(finDeMois(pack, p)).toBe(true);
    const piscines = equivalence(pack, p.mois.impacts, 'OLYMPIC_POOL');
    expect(piscines.valeur).toBeCloseTo(p.mois.impacts.eauL / LITRES_PAR_PISCINE);
    expect(p.mois.impactsSobres.eauL).toBeLessThan(p.mois.impacts.eauL);
  });
});
