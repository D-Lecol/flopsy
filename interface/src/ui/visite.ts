/**
 * La visite du datacenter : ce qui s'affiche quand on est entré dans la salle des serveurs.
 * - un panneau pour suivre un flux à la fois (électricité, eau, air, données) et pour ressortir ;
 * - une fiche par machine : à quoi elle sert, en deux ou trois phrases, et un lien vers le vrai calcul du jeu.
 *
 * Aucun chiffre n'est écrit ici : ceux qui apparaissent viennent du pack, avec leur source (pastilles).
 */
import { gpuDuDatacenter, type Journee, type Partie } from '../../../src/jeu/index.js';
import type { Pack, Palier } from '../../../src/jeu/pack.js';
import { esc } from '../format.js';
import { NOM_IA, type Valeur } from './calculs.js';
import { ICONES, type NomIcone } from './icones.js';
import { pastille } from './infobulle.js';

export type Flux = 'elec' | 'eau' | 'air' | 'fibre';
interface Lien { cle: string; texte: string }
const VOIR = {
  eau: { cle: 'jauge.eau', texte: 'Combien d’eau pour une question ?' },
  energie: { cle: 'jauge.energie', texte: 'Combien d’électricité pour une question ?' },
  metaux: { cle: 'jauge.metaux', texte: 'Combien de métaux pour une question ?' },
  clients: { cle: 'jauge.satisfaction', texte: 'Mes clients sont-ils contents ?' },
} satisfies Record<string, Lien>;

const FLUX: Record<Flux, { nom: string; icone: NomIcone; texte: string; voir: (p: Partie) => Lien }> = {
  elec: { nom: 'Électricité', icone: 'eclair', texte: 'Elle vient de la centrale, passe par les onduleurs, puis descend dans chaque baie. Les puces la transforment en calcul… et surtout en chaleur.', voir: () => VOIR.energie },
  eau: { nom: 'Eau', icone: 'goutte', texte: 'Froide (bleu), elle prend la chaleur des puces. Chaude (rouge), elle part la perdre dehors, dans les tours, où une partie s’évapore.', voir: () => VOIR.eau },
  air: { nom: 'Air', icone: 'vent', texte: 'Froid (bleu), il sort du plancher devant les baies. Chaud (orange), il ressort derrière et remonte vers les climatiseurs.', voir: (p) => ({ cle: `refroidissement.${p.decisions.refroidissement}`, texte: 'Que coûte mon refroidissement ?' }) },
  fibre: { nom: 'Données', icone: 'bulle', texte: 'Les questions arrivent par la fibre optique, vont vers des puces libres, et les réponses repartent par le même chemin.', voir: () => VOIR.clients },
};

/** Le panneau de la visite. `suivi` : le flux mis en avant, ou `null` pour tout voir. */
export function panneau(p: Partie, suivi: Flux | null): string {
  const f = suivi && FLUX[suivi], voir = f && f.voir(p);
  return `<div class="visite-tete"><b>Dans le datacenter</b><button class="sortir" data-action="sortir">${ICONES.sortie}<span>Sortir</span></button></div>
    <div class="flux" role="group" aria-label="Suivre un flux">${(Object.keys(FLUX) as Flux[]).map((k) => `<button class="${k}" data-action="suivre" data-flux="${k}" aria-pressed="${k === suivi}">${ICONES[FLUX[k].icone]}<span>${FLUX[k].nom}</span></button>`).join('')}</div>
    <p>${f ? `${esc(f.texte)} <button class="lien" data-info="${esc(voir!.cle)}">${esc(voir!.texte)}</button>` : 'Choisis ce que tu veux suivre, ou touche une machine pour savoir à quoi elle sert.'}</p>`;
}

interface Fiche { titre: string; icone: NomIcone; texte: string[]; valeurs?: Valeur[]; voir?: Lien }

const FICHES: Record<string, (pack: Pack, p: Partie) => Fiche> = {
  clims: (pack, p) => {
    const choix = pack.refroidissements.find((f) => f.id === p.decisions.refroidissement)!;
    return { titre: 'Les climatiseurs', icone: 'vent', texte: [
      'Ils aspirent l’air chauffé par les puces, le refroidissent contre des tuyaux d’eau froide, puis le soufflent sous le plancher.',
      `Ton réglage actuel : ${choix.nom.toLowerCase()}. ${choix.description}`,
    ], voir: { cle: `refroidissement.${choix.id}`, texte: 'Voir les chiffres et leur source' } };
  },
  reseau: () => ({ titre: 'Le réseau', icone: 'bulle', texte: [
    'Les questions arrivent ici par la fibre optique : des fils de verre, fins comme des cheveux, où passe de la lumière.',
    'Ces armoires envoient chaque question vers des puces libres, puis renvoient la réponse. Si toutes les puces sont prises, la question reste sans réponse.',
  ], voir: VOIR.clients }),
  eau: () => ({ titre: 'L’échangeur d’eau', icone: 'goutte', texte: [
    'Deux circuits d’eau se frôlent sans se mélanger. L’eau de la salle, chauffée par les puces, donne sa chaleur à l’eau qui part vers les tours.',
    'L’eau de la salle tourne en boucle et ne se perd pas. C’est dehors, dans les tours, qu’une partie s’évapore : il faut alors en reprendre dans la réserve de la ville.',
  ], voir: VOIR.eau }),
  onduleurs: () => ({ titre: 'Les onduleurs', icone: 'eclair', texte: [
    'Toute l’électricité de la salle passe par ces armoires. Elles rendent le courant bien régulier : les puces ne supportent pas les à-coups.',
    'Si le courant est coupé, elles basculent sur les batteries sans que les serveurs s’en aperçoivent.',
  ], voir: VOIR.energie }),
  batteries: () => ({ titre: 'Les batteries', icone: 'eclair', texte: [
    'En cas de coupure de courant, elles prennent le relais tout de suite, le temps que les groupes électrogènes (les gros moteurs verts, dehors) démarrent.',
    'Elles contiennent des métaux, comme les puces : il faut les fabriquer, puis les recycler.',
  ], voir: VOIR.metaux }),
  stockage: (_, p) => ({ titre: 'Le stockage', icone: 'document', texte: [
    'Des centaines de disques gardent les données et les modèles d’IA : ce sont de très gros fichiers, remplis de nombres.',
    'Pour répondre, un modèle doit être copié en entier dans la mémoire des puces. Plus il est gros, plus il lui faut de puces.',
  ], voir: { cle: `modele.${PALIERS_DU_PLUS_GROS.find((x) => Object.values(p.decisions.routage).includes(x)) ?? 'grand'}`, texte: 'Combien de puces pour un modèle ?' } }),
  controle: () => ({ titre: 'Le poste de contrôle', icone: 'personne', texte: [
    'D’ici, on surveille la température, l’eau, l’électricité et les pannes, le jour comme la nuit.',
    'Un datacenter est rempli de machines, mais presque vide de gens : quelques techniciens suffisent pour une salle entière.',
  ] }),
  usage: (pack) => ({ titre: 'Les puces usées', icone: 'metal', texte: [
    'Une puce s’use et finit remplacée par un modèle plus récent. On répare ce qu’on peut ; le reste part dans le bac de tri, puis à la déchetterie.',
    'Chaque question use un tout petit peu les puces : le jeu compte cette part de fabrication dans les métaux et dans le CO₂.',
  ], valeurs: [
    { valeur: pack.constantes.dureeDeVieS / (365 * 86400), unite: 'ans', nom: 'durée de vie d’un serveur', cible: 'dechets', ref: 'dureeDeVieS' },
    { valeur: pack.prixGpuEuro, unite: '€', nom: 'prix d’une puce', ref: 'prix.gpuDollar' },
  ], voir: VOIR.metaux }),
  feu: () => ({ titre: 'Contre le feu', icone: 'nuage', texte: [
    'On n’arrose pas des serveurs avec de l’eau. En cas d’incendie, ces bouteilles libèrent un gaz qui étouffe les flammes sans abîmer les machines.',
  ] }),
  cables: () => ({ titre: 'Les chemins de câbles', icone: 'code', texte: [
    'Au-dessus des baies passent l’électricité (orange) et les données (violet). Les tuyaux d’eau froide (bleu) et chaude (rouge) suivent la même route.',
    'Tout est rangé en hauteur : on peut ainsi changer un serveur sans couper les autres.',
  ] }),
  plancher: () => ({ titre: 'Le faux plancher', icone: 'vent', texte: [
    'Le sol est surélevé. Dessous, l’air froid circule comme dans un grand tuyau et ressort par les dalles percées, juste devant les baies.',
    'L’air chaud, plus léger, monte de l’autre côté. On ne mélange pas les deux : c’est autant d’électricité économisée.',
  ] }),
};
const PALIERS_DU_PLUS_GROS: Palier[] = ['grand', 'moyen', 'petit'];

/** La fiche d'une clé `visite.*`, ou `undefined` si elle n'existe pas. */
export function ficheVisite(pack: Pack, p: Partie, j: Journee, cle: string): string | undefined {
  const m = /^visite\.puces\.(petit|moyen|grand|libres)$/.exec(cle)?.[1] as Palier | 'libres' | undefined;
  const f = m ? fichePuces(pack, j, m) : FICHES[cle.replace(/^visite\./, '')]?.(pack, p);
  if (!f) return undefined;
  return `<div class="visite"><div class="t">${ICONES[f.icone]} ${esc(f.titre)}</div>${f.texte.map((t) => `<p>${esc(t)}</p>`).join('')}
    ${f.valeurs ? `<div class="calc-ligne">${f.valeurs.map(pastille).join('')}</div><div class="source-choisie"><span class="meta">Touche une valeur pour lire sa source.</span></div>` : ''}
    ${f.voir ? `<button class="vers-calcul" data-info="${esc(f.voir.cle)}">${esc(f.voir.texte)}</button>` : ''}</div>`;
}

function fichePuces(pack: Pack, j: Journee, palier: Palier | 'libres'): Fiche {
  const valeurs: Valeur[] = [
    { valeur: pack.reglages.serveursParRack, unite: '', nom: 'serveurs par baie', ref: 'jeu.serveursParRack' },
    { valeur: pack.constantes.gpuParServeur, unite: '', nom: 'puces par serveur', ref: 'gpuParServeur' },
  ];
  const total = gpuDuDatacenter(pack), occupees = Object.values(j.gpuParPalier).reduce((a, b) => a + b, 0);
  if (palier === 'libres') return { titre: 'Des puces libres', icone: 'rack', valeurs, texte: [
    `Ces puces attendent. En ce moment, ${occupees} puces sur ${total} travaillent.`,
    'Quand les questions seront plus nombreuses, les IA s’installeront ici. Les baies de calcul se remplissent de gauche à droite.',
  ], voir: VOIR.clients };
  const n = j.gpuParPalier[palier];
  return { titre: `La ${NOM_IA[palier]} IA au travail`, icone: 'rack', valeurs, texte: [
    `Chaque carré allumé est une puce (GPU) qui calcule. En ce moment, la ${NOM_IA[palier]} IA en occupe ${n} sur ${total}.`,
    'Une puce ne suffit pas : le modèle doit tenir en entier dans la mémoire. Les puces d’un même serveur se partagent alors le travail.',
  ], voir: { cle: `modele.${palier}`, texte: 'Pourquoi autant de puces ?' } };
}
