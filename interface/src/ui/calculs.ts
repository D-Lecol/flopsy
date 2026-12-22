/**
 * Les explications des infobulles : le calcul, avec les valeurs de la partie en cours.
 * Chaque valeur est une pastille : un clic met en évidence l'élément du décor concerné (`cible`)
 * et affiche sa source (`ref`, une clé de `pack.references`).
 */
import { arrondiPuissanceDeDeux, memoireModeleGo } from '../../../src/calcul/materiel.js';
import type { DetailCalcul } from '../../../src/calcul/types.js';
import type { Pack, Palier, UsageDuJeu } from '../../../src/jeu/pack.js';
import { coutEuro, coutRequete, LITRES_PAR_PISCINE, modeleDe, totalCout, type Partie } from '../../../src/jeu/index.js';
import type { NomIcone } from './icones.js';

/** Les éléments du décor qu'une valeur peut désigner (voir scene/paysage.ts). */
export type Cible = 'racks-petit' | 'racks-moyen' | 'racks-grand' | 'tour' | 'centrale' | 'reservoir' | 'dechets' | 'fibre' | 'ville';

/** La taille de chaque IA, dite simplement. */
export const NOM_IA: Record<Palier, string> = { petit: 'petite', moyen: 'moyenne', grand: 'grande' };

/** Ce que fait chaque usage, dit simplement : [une fois, au pluriel] (pour les titres des fiches de calcul). */
export const ACTION_USAGE: Record<string, [string, string]> = {
  'write-an-email': ['écrire 1 mail', 'mails'],
  'small-conversation-with-a-chatbot': ['avoir 1 petite conversation', 'conversations'],
  'write-a-5-page-report': ['écrire 1 rapport de 5 pages', 'rapports'],
  'assist-application-development': ['aider à coder 1 application', 'aides au code'],
};

export interface Valeur { valeur: number; unite: string; nom: string; cible?: Cible; ref?: string }
export type Terme = string | Valeur;
export interface Ligne { titre?: string; termes: Terme[]; resultat: { valeur: number; unite: string } }
export interface Explication { titre: string; icone: NomIcone; couleur: string; lignes: Ligne[]; note?: string }

interface Contexte {
  pack: Pack;
  partie: Partie;
  usage: UsageDuJeu;
  palier: Palier;
  d: DetailCalcul;
  /** Comment dire la journée de `partie.derniereJournee` : « Hier », ou « Le jour 12 » sur la facture d'un jour passé. */
  quand: string;
}

export function contexte(pack: Pack, partie: Partie, usage: UsageDuJeu, quand = 'Hier'): Contexte {
  const palier = partie.decisions.routage[usage.id]!;
  return { pack, partie, usage, palier, quand, d: coutRequete(pack, partie.zone, partie.decisions, palier, usage) };
}

const racks = (p: Palier): Cible => `racks-${p}`;
const froid = (c: Contexte) => c.pack.refroidissements.find((r) => r.id === c.partie.decisions.refroidissement)!;
const mix = (c: Contexte) => c.pack.pays.find((p) => p.zone === c.partie.zone)!.mix;
/** « avec la grande IA (Kimi K2.5) » */
const avecIa = (c: Contexte) => `avec la ${NOM_IA[c.palier]} IA (${modeleDe(c.pack, c.palier).libelle})`;
/** « Pour écrire 1 mail, avec la grande IA (Kimi K2.5) » ; un usage inconnu (partie du professeur) garde son nom. */
const titreRequete = (c: Contexte) => `Pour ${ACTION_USAGE[c.usage.id]?.[0] ?? `« ${c.usage.libelle.toLowerCase()} »`}, ${avecIa(c)}`;

export function eau(c: Contexte): Explication {
  const f = froid(c), j = c.partie.derniereJournee;
  const reserve = c.pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE;
  const lignes: Ligne[] = [{
    titre: titreRequete(c),
    termes: [
      { valeur: c.d.energieInformatiqueKwh * 1000, unite: 'Wh', nom: 'électricité des serveurs', cible: racks(c.palier) }, '× (',
      { valeur: f.wueLParKwh, unite: 'L/kWh', nom: 'eau du refroidissement', cible: 'tour', ref: `refroidissement.${f.id}.wue` }, '+',
      { valeur: f.pue, unite: '', nom: 'PUE', cible: 'tour', ref: `refroidissement.${f.id}.pue` }, '×',
      { valeur: mix(c).eauLParKwh, unite: 'L/kWh', nom: 'eau des centrales', cible: 'centrale', ref: `pays.${c.partie.zone}.mix.eau` }, ')',
    ],
    resultat: { valeur: c.d.eauL * 1000, unite: 'mL' },
  }];
  if (j) lignes.push({ titre: `${c.quand}, pour tout le datacenter`, termes: [{ valeur: j.servies, unite: 'requêtes', nom: 'servies', cible: 'fibre' }, '× en moyenne', { valeur: (j.impacts.eauL / Math.max(1, j.servies)) * 1000, unite: 'mL', nom: 'par requête' }], resultat: { valeur: j.impacts.eauL / 1000, unite: 'm³' } });
  lignes.push({ titre: 'La réserve', termes: [{ valeur: c.partie.total.eauL / 1000, unite: 'm³', nom: 'utilisés', cible: 'reservoir' }, '÷', { valeur: reserve / 1000, unite: 'm³', nom: 'réserve (choix de jeu)', cible: 'reservoir', ref: 'jeu.reserve' }, '× 100'], resultat: { valeur: (c.partie.total.eauL / reserve) * 100, unite: '% utilisés' } });
  return { titre: 'Eau', icone: 'goutte', couleur: '--eau', lignes };
}

export function energie(c: Contexte): Explication {
  const f = froid(c), j = c.partie.derniereJournee;
  const lignes: Ligne[] = [
    { titre: titreRequete(c), termes: ['(',
      { valeur: c.d.energieGpusKwh * 1000, unite: 'Wh', nom: `${c.d.nbGpu} GPU`, cible: racks(c.palier), ref: 'regressionEnergie.alpha' }, '+',
      { valeur: c.d.energieServeurKwh * 1000, unite: 'Wh', nom: 'reste du serveur', cible: racks(c.palier), ref: 'puissanceServeurKw' }, ') ×',
      { valeur: f.pue, unite: '', nom: 'PUE (refroidissement)', cible: 'tour', ref: `refroidissement.${f.id}.pue` },
    ], resultat: { valeur: c.d.energieKwh * 1000, unite: 'Wh' } },
  ];
  if (j) lignes.push({ titre: `${c.quand}, ramené à un an`, termes: [{ valeur: j.impacts.energieKwh / 1000, unite: 'MWh', nom: 'par jour' }, '× 365 ÷', { valeur: 4200, unite: 'MWh', nom: 'une éolienne en un an', ref: 'eq.YEARLY_WIND_ENERGY_EQ' }], resultat: { valeur: (j.impacts.energieKwh * 365) / 4_200_000, unite: 'éoliennes' } });
  return { titre: 'Électricité', icone: 'eclair', couleur: '--energie', lignes };
}

export function co2(c: Contexte): Explication {
  const usage = c.d.usage.gwp, fab = c.d.fabrication.gwp;
  return { titre: 'CO₂', icone: 'nuage', couleur: '--co2', lignes: [
    { titre: titreRequete(c), termes: [
      { valeur: c.d.energieKwh * 1000, unite: 'Wh', nom: 'électricité', cible: racks(c.palier) }, '×',
      { valeur: mix(c).parKwh.gwp * 1000, unite: 'g/kWh', nom: 'CO₂ des centrales', cible: 'centrale', ref: `pays.${c.partie.zone}.mix.gwp` }, '÷ 1000 +',
      { valeur: fab * 1000, unite: 'g', nom: 'fabrication du matériel', cible: 'dechets', ref: 'fabricationGpu.gwp' },
    ], resultat: { valeur: (usage + fab) * 1000, unite: 'g' } },
  ] };
}

export function metaux(c: Contexte): Explication {
  return { titre: 'Métaux', icone: 'metal', couleur: '--metaux', lignes: [
    { titre: titreRequete(c), termes: [
      { valeur: c.d.energieKwh * 1000, unite: 'Wh', nom: 'électricité', cible: racks(c.palier) }, '×',
      { valeur: mix(c).parKwh.adpe * 1e6, unite: 'mg/kWh', nom: 'métaux des centrales', cible: 'centrale', ref: `pays.${c.partie.zone}.mix.adpe` }, '÷ 1000 +',
      { valeur: c.d.fabrication.adpe * 1e6, unite: 'mg', nom: 'fabrication des GPU', cible: 'dechets', ref: 'fabricationGpu.adpe' },
    ], resultat: { valeur: c.d.total.adpe * 1e6, unite: 'mg Sb éq.' } },
  ], note: 'Les métaux se comptent en antimoine équivalent : une mesure de l’épuisement des ressources minérales.' };
}

export function argent(c: Contexte): Explication {
  const pays = c.pack.pays.find((p) => p.zone === c.partie.zone)!, j = c.partie.derniereJournee;
  const cout = coutEuro(c.pack, c.partie.zone, c.d);
  const lignes: Ligne[] = [
    { titre: `Pour 1 000 ${ACTION_USAGE[c.usage.id]?.[1] ?? `« ${c.usage.libelle.toLowerCase()} »`}, ${avecIa(c)} : l’électricité`, termes: [
      { valeur: c.d.energieKwh * 1000, unite: 'kWh', nom: 'électricité pour 1 000', cible: racks(c.palier) }, '×',
      { valeur: pays.prixElectriciteEuroParKwh, unite: '€/kWh', nom: `prix (${pays.nom})`, cible: 'centrale', ref: `pays.${pays.zone}.prix` },
    ], resultat: { valeur: cout.electriciteEuro * 1000, unite: '€' } },
    { titre: 'L’usure des puces (GPU) pour ces 1 000 questions', termes: [
      { valeur: c.d.partDeVieUtilisee * 1000, unite: '', nom: 'part de leur vie de 3 ans', ref: 'dureeDeVieS' }, '×',
      { valeur: c.d.nbGpu, unite: 'GPU', nom: 'occupés', cible: racks(c.palier) }, '×',
      { valeur: c.pack.prixGpuEuro, unite: '€', nom: 'prix d’un GPU', cible: racks(c.palier), ref: 'prix.gpuDollar' },
    ], resultat: { valeur: cout.materielEuro * 1000, unite: '€' } },
  ];
  if (j) lignes.push({ titre: `${c.quand}, pour tout le datacenter`, termes: [{ valeur: j.couts.electriciteEuro, unite: '€', nom: 'électricité', cible: 'centrale' }, '+', { valeur: j.couts.materielEuro, unite: '€', nom: 'usure des puces', cible: racks(c.palier) }], resultat: { valeur: totalCout(j.couts), unite: '€' } });
  // Le taux est exigé par verifierPack ; la phrase compare vraiment recettes et coûts de la partie.
  const recettes = c.partie.recettesDollar / c.pack.references['prix.dollarsParEuro']!.valeur.bas!;
  const coutPartie = totalCout(c.partie.couts);
  const comparaison = recettes < coutPartie ? 'moins' : recettes > coutPartie ? 'plus' : 'autant';
  return { titre: 'Coût du datacenter', icone: 'argent', couleur: '--metaux', lignes,
    note: `${c.partie.recettesDollar > 1 ? `Les clients ont payé ${Math.round(recettes).toLocaleString('fr-FR')} € jusqu’ici : ${comparaison} que ce qu’a coûté le datacenter (${Math.round(coutPartie).toLocaleString('fr-FR')} €). ` : ''}Le budget de ${c.pack.reglages.budgetEuro.toLocaleString('fr-FR')} € est un choix de jeu.` };
}

export function satisfaction(c: Contexte): Explication {
  const j = c.partie.derniereJournee;
  return { titre: 'Clients satisfaits', icone: 'sourire', couleur: '--argent', lignes: j ? [
    { titre: c.quand, termes: [{ valeur: j.qualite * j.demande, unite: 'requêtes', nom: 'bien servies', cible: 'fibre' }, '÷', { valeur: j.demande, unite: 'requêtes', nom: 'demandées' }, '× 100'], resultat: { valeur: j.qualite * 100, unite: '%' } },
  ] : [], note: `Bien servie : il y avait assez de machines, une IA assez grande et une réponse à temps. Sous ${Math.round(c.pack.reglages.satisfactionMinimale * 100)} % pendant 7 jours, les clients partent (choix de jeu).` };
}

/** Combien de GPU un modèle occupe : étape 1 du moteur de calcul. */
export function gpu(c: Contexte, palier: Palier): Explication {
  const k = c.pack.constantes, m = modeleDe(c.pack, palier).modele;
  const go = memoireModeleGo(m.paramsTotalMd.haut, k.bitsParParametre, k.surcoutMemoire);
  return { titre: modeleDe(c.pack, palier).libelle, icone: 'rack', couleur: `--${palier}`, lignes: [
    { titre: 'Mémoire pour charger le modèle', termes: [
      { valeur: k.surcoutMemoire, unite: '', nom: 'marge', ref: 'surcoutMemoire' }, '×',
      { valeur: m.paramsTotalMd.haut, unite: 'Md', nom: 'paramètres', cible: racks(palier), ref: `modele.${palier}.paramsTotalMd` }, '×',
      { valeur: k.bitsParParametre, unite: 'bits', nom: 'par paramètre', ref: 'bitsParParametre' }, '÷ 8',
    ], resultat: { valeur: go, unite: 'Go' } },
    { titre: 'GPU par copie (arrondi à 1, 2, 4, 8…)', termes: [{ valeur: go, unite: 'Go', nom: 'mémoire' }, '÷', { valeur: k.memoireGpuGo, unite: 'Go', nom: 'par GPU H100', cible: racks(palier), ref: 'memoireGpuGo' }], resultat: { valeur: arrondiPuissanceDeDeux(Math.ceil(go / k.memoireGpuGo)), unite: 'GPU' } },
  ] };
}

/** L'explication d'une clé `data-info` (jauge, élément du décor, carte de requête). */
export function explication(c: Contexte, cle: string): Explication | null {
  const m = /^(?:jauge|requete|scene)\.(\w+)$/.exec(cle)?.[1];
  const palier = /^modele\.(petit|moyen|grand)$/.exec(cle)?.[1] as Palier | undefined;
  if (palier) return gpu(c, palier);
  switch (m) {
    case 'eau': case 'reservoir': case 'tour': case 'ville': return eau(c);
    case 'energie': case 'datacenter': return energie(c);
    case 'co2': case 'centrale': return co2(c);
    case 'metaux': case 'dechets': return metaux(c);
    case 'argent': return argent(c);
    case 'satisfaction': case 'fibre': return satisfaction(c);
    case 'racks': return gpu(c, c.palier);
    default: return null;
  }
}
