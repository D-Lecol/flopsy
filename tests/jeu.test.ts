import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  avancer, coutEuro, coutRequete, decider, equivalence, finDeMois, gpuDuDatacenter, gpuParCopie, LITRES_PAR_PISCINE,
  nouvellePartie, repartirGpu, simulerJournee, totalCout, type Pack, type Partie,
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

  it('le coût d’une question = son électricité au prix du pays + l’usure des GPU qu’elle occupe', () => {
    const p = nouvellePartie(pack, 'FRA');
    const mail = pack.usages[0]!;
    const d = coutRequete(pack, 'FRA', p.decisions, 'grand', mail);
    const c = coutEuro(pack, 'FRA', d);
    expect(c.electriciteEuro).toBeCloseTo(d.energieKwh * pack.pays.find((x) => x.zone === 'FRA')!.prixElectriciteEuroParKwh);
    expect(c.materielEuro).toBeCloseTo(d.partDeVieUtilisee * d.nbGpu * pack.prixGpuEuro);
    // Le grand modèle coûte bien plus cher que le petit pour le même mail.
    expect(totalCout(c)).toBeGreaterThan(10 * totalCout(coutEuro(pack, 'FRA', coutRequete(pack, 'FRA', p.decisions, 'petit', mail))));
  });

  it('tout envoyer au grand modèle fait perdre (budget, ou eau en Suède) ; router sobrement tient la partie', () => {
    for (const zone of pack.pays.map((x) => x.zone)) {
      const gourmand = jouerJusquaLaFin(nouvellePartie(pack, zone));
      expect(['budget', 'eau'], zone).toContain(gourmand.fin);
      const sobre = jouerJusquaLaFin(decider(pack, nouvellePartie(pack, zone), { routage: SOBRE }));
      expect(sobre.fin, zone).toBe('terminee');
      expect(totalCout(sobre.couts)).toBeLessThan(pack.reglages.budgetEuro);
      expect(sobre.total.eauL).toBeLessThan(pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE);
    }
  });

  it('les clients paient moins que ce que coûte le datacenter', () => {
    const p = jouerJusquaLaFin(decider(pack, nouvellePartie(pack, 'FRA'), { routage: SOBRE }));
    const taux = pack.references['prix.dollarsParEuro']!.valeur.bas!;
    expect(p.recettesDollar / taux).toBeLessThan(totalCout(p.couts));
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
