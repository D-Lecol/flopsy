/**
 * Le mode professeur : préparer une partie avec n'importe quel pays ou modèle de la base, l'essayer
 * (simulation de stratégies types), et produire le fichier de partie (.json) que le jeu charge.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Base } from '../db/client.js';
import { lireDonneesDuPack, nomsDesPays } from '../db/depots.js';
import { RACINE } from '../donnees/chemins.js';
import { nomFrancais } from '../donnees/extraire/prix.js';
import { appliquerConfiguration, construirePack, type ConfigurationPartie, type ReglagesJson } from '../donnees/pack-jeu.js';
import type { Pack, Palier } from '../jeu/pack.js';
import { avancer, decider, LITRES_PAR_PISCINE, nouvellePartie, totalCout } from '../jeu/simulation.js';
import { SaisieInvalide } from './calculs.js';

const reglagesParDefaut = async () => JSON.parse(await readFile(join(RACINE, 'data', 'jeu.json'), 'utf-8')) as ReglagesJson;

/** Ce que le professeur peut choisir : pays (avec mix et prix), modèles, usages, refroidissements, réglages par défaut. */
export async function optionsDuJeu(db: Base) {
  const [d, noms, defaut] = await Promise.all([lireDonneesDuPack(db), nomsDesPays(db), reglagesParDefaut()]);
  const prix = new Map(d.prix_electricite.map((p) => [p.zone, p.prix_eur_par_kwh]));
  return {
    pays: d.mix_electriques
      // Seulement les pays aux données complètes (aucune valeur mondiale empruntée), avec un prix connu.
      .filter((m) => prix.has(m.zone) && m.valeurs_mondiales.length === 0)
      .map((m) => ({ zone: m.zone, nom: defaut.pays.find((p) => p.zone === m.zone)?.nom ?? nomFrancais(m.zone) ?? noms.get(m.zone) ?? m.zone, gwpGParKwh: m.gwp_kg_par_kwh * 1000, eauLParKwh: m.eau_l_par_kwh, prixEuroParKwh: prix.get(m.zone)! })),
    modeles: d.modeles
      .filter((m) => m.prix_sortie_dollar_par_token !== null && m.prix_sortie_dollar_par_token > 0)
      .map((m) => ({ fournisseur: m.fournisseur, nom: m.nom, actifsMd: m.params_actifs_haut, totalMd: m.params_total_haut, taillePubliee: m.architecture_publiee, prixDollarParMillion: m.prix_sortie_dollar_par_token! * 1e6 }))
      .sort((a, b) => a.actifsMd - b.actifsMd),
    usages: d.scenarios.map((s) => ({ id: s.id, libelle: s.libelle, tokens: s.tokens })),
    refroidissements: defaut.refroidissements.map((f) => ({ id: f.id, nom: f.nom, description: f.description })),
    defaut,
  };
}

/** Le pack d'une partie préparée : les données de la base, avec les choix du professeur. */
export async function packPersonnalise(db: Base, config: ConfigurationPartie & { nom?: string }): Promise<Pack> {
  const [d, noms, defaut] = await Promise.all([lireDonneesDuPack(db), nomsDesPays(db), reglagesParDefaut()]);
  try {
    const reglages = appliquerConfiguration(defaut, config, (zone) => nomFrancais(zone) ?? noms.get(zone) ?? zone);
    return construirePack(d, { ...reglages, ...(config.nom ? { nom: config.nom } : {}) });
  } catch (e) {
    throw new SaisieInvalide(e instanceof Error ? e.message : String(e));
  }
}

/** Essaie la partie avec trois stratégies types, dans chaque pays : pour vérifier qu'elle est jouable. */
export function simulerStrategies(pack: Pack) {
  const strategies: Record<string, (palierMinimum: Palier) => Palier> = {
    'Tout à la grande IA': () => 'grand',
    'La plus petite IA qui suffit': (min) => min,
    'Tout à la petite IA': () => 'petit',
  };
  return pack.pays.map((p) => ({
    zone: p.zone,
    nom: p.nom,
    strategies: Object.entries(strategies).map(([nom, choix]) => {
      const routage = Object.fromEntries(pack.usages.map((u) => [u.id, choix(u.palierMinimum)]));
      let partie = decider(pack, nouvellePartie(pack, p.zone), { routage });
      while (!partie.fin) partie = avancer(pack, partie);
      return {
        nom,
        fin: partie.fin,
        jours: partie.jour,
        coutEuro: totalCout(partie.couts),
        budgetUtilise: totalCout(partie.couts) / pack.reglages.budgetEuro,
        eauUtilisee: partie.total.eauL / (pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE),
        satisfaction: partie.satisfaction,
      };
    }),
  }));
}

