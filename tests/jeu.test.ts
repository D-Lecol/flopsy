import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  avancer, coutRequete, decider, equivalence, finDeMois, gpuDuDatacenter, gpuParCopie, LITRES_PAR_PISCINE,
  nouvellePartie, repartirGpu, simulerJournee, type Pack, type Partie,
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
  });

  it('le datacenter répartit ses GPU selon le besoin, et partage quand il est plein', () => {
    const jour = 86_400 * 64;
    const assez = repartirGpu(pack, 64, { petit: jour * 3, moyen: jour, grand: 0 });
    expect(assez.gpu).toEqual({ petit: 3, moyen: 8, grand: 0 });
    const tropPlein = repartirGpu(pack, 64, { petit: 0, moyen: 0, grand: jour * 100 });
    expect(tropPlein.occupation).toBeGreaterThan(1);
    expect(tropPlein.gpu.grand).toBeLessThanOrEqual(gpuDuDatacenter(pack));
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

  it('tout envoyer au petit modèle déçoit les clients (rapports et code mal servis)', () => {
    const toutPetit = Object.fromEntries(pack.usages.map((u) => [u.id, 'petit' as const]));
    const j = simulerJournee(pack, decider(pack, nouvellePartie(pack, 'USA'), { routage: toutPetit }));
    expect(j.qualite).toBeLessThan(pack.reglages.satisfactionMinimale);
    expect(jouerJusquaLaFin(decider(pack, nouvellePartie(pack, 'USA'), { routage: toutPetit })).fin).toBe('clients');
  });

  it('tout envoyer au grand modèle épuise la réserve d’eau ; router sobrement tient la partie', () => {
    const gourmand = jouerJusquaLaFin(nouvellePartie(pack, 'USA'));
    expect(gourmand.fin).toBe('eau');
    const sobre = jouerJusquaLaFin(decider(pack, nouvellePartie(pack, 'USA'), { routage: SOBRE }));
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
